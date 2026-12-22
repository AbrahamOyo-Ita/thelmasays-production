import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { sendEmail } from "@/lib/email";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { parseNairaInput } from "@/lib/money";
import { checkReceipt, RECEIPT_MAX_BYTES } from "@/lib/receipt-file";
import { getFileStore } from "@/lib/storage";
import { makeReference } from "@/lib/reference";
import { submitTransfer } from "@/domain/fin/bank-transfers";
import { kickNotifications } from "@/domain/ntf/kick";

/**
 * POST /api/payments/transfers (FND-PAY-10, D-034): multipart upload of a bank transfer receipt for a guest pay link.
 * The amount the customer types is only a hint for staff; nothing is paid until staff confirm against the bank.
 */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > RECEIPT_MAX_BYTES + 64 * 1024) throw new DomainError("VALIDATION_FAILED", "That file is over 4 MB. Send a screenshot instead.", { receipt: "Too large." });
    const form = await request.formData().catch(() => null);
    if (!form) throw new DomainError("VALIDATION_FAILED", "Choose a photo or PDF of your receipt.", { receipt: "Required." });
    const file = form.get("receipt");
    if (!(file instanceof File)) throw new DomainError("VALIDATION_FAILED", "Choose a photo or PDF of your receipt.", { receipt: "Required." });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const claimedRaw = String(form.get("claimed") ?? "").trim();
    const claimed = claimedRaw ? parseNairaInput(claimedRaw) : null;
    if (claimedRaw && claimed === null) throw new DomainError("VALIDATION_FAILED", "Enter the amount you sent, like 60,000.", { claimed: "Check the amount." });
    const paidOn = String(form.get("paidOn") ?? "").trim() || null;
    if (paidOn && !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) throw new DomainError("VALIDATION_FAILED", "Enter the date you paid.", { paidOn: "Check the date." });
    const payerName = String(form.get("payerName") ?? "").trim().slice(0, 120) || null;
    const number = String(form.get("number") ?? "");
    const token = String(form.get("token") ?? "");

    if (!databaseConfigured() && demoAllowed()) {
      // Preview without a database: check the file, store nothing, say so (D-033).
      const check = checkReceipt(bytes);
      if (!check.ok) throw new DomainError("VALIDATION_FAILED", check.message, { receipt: check.message });
      if (token !== "demo") throw new DomainError("NOT_FOUND", "This payment link is not valid any more. Ask us for a new one.");
      return NextResponse.json({ reference: makeReference("TRF", 7), replay: false, demo: true }, { headers: { "x-request-id": requestId } });
    }

    const store = getFileStore();
    if (!store) throw new DomainError("SERVICE_UNAVAILABLE", "Receipt uploads are not available yet. Message us on WhatsApp to confirm your payment.");
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const result = await submitTransfer({ number, token, file: bytes, claimedKobo: claimed, paidOn, payerName, idempotencyKey: key }, { store, sendEmail, origin });
    kickNotifications();
    return NextResponse.json({ ...result, demo: false }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
