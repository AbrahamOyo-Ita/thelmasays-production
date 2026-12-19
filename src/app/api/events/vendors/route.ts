import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { applyAsVendor } from "@/domain/evt/vendors";
import { vendorSchema } from "@/domain/evt/vendor-schema";
import { kickNotifications } from "@/domain/ntf/kick";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { emailConfigured, sendEmail } from "@/lib/email";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { RECEIPT_MAX_BYTES } from "@/lib/receipt-file";
import { makeReference } from "@/lib/reference";
import { getFileStore } from "@/lib/storage";

/** POST /api/events/vendors (EVT-201): multipart, up to 2 documents (`doc1`, `doc2` with `doc1Label`, `doc2Label`). Idempotency-Key required. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    if (Number(request.headers.get("content-length") ?? 0) > 2 * RECEIPT_MAX_BYTES + 128 * 1024) {
      throw new DomainError("VALIDATION_FAILED", "Your files are too large. Each must be under 4 MB.");
    }
    const form = await request.formData().catch(() => null);
    if (!form) throw new DomainError("VALIDATION_FAILED", "Fill in the form, then send it.");
    const text = (k: string) => { const v = form.get(k); return typeof v === "string" ? v : undefined; };
    const parsed = vendorSchema.safeParse({
      eventId: text("eventId"), contactName: text("contactName"), email: text("email"), phone: text("phone") || undefined, businessName: text("businessName"),
      category: text("category"), products: text("products"), spaceNeeds: text("spaceNeeds") ?? "", needsPower: text("needsPower") ?? "no",
    });
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
      throw new DomainError("VALIDATION_FAILED", "Some details need another look.", fields);
    }
    const documents: { label: string; bytes: Uint8Array }[] = [];
    for (const n of [1, 2]) {
      const f = form.get(`doc${n}`);
      if (f instanceof File && f.size > 0) documents.push({ label: (text(`doc${n}Label`) ?? "").trim(), bytes: new Uint8Array(await f.arrayBuffer()) });
    }
    if (!databaseConfigured() && demoAllowed()) {
      return NextResponse.json({ reference: makeReference("VD"), replay: false, demo: true }, { headers: { "x-request-id": requestId } });
    }
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const r = await applyAsVendor({ ...parsed.data, phone: parsed.data.phone ?? null, documents, idempotencyKey: key },
      { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin, store: getFileStore() });
    kickNotifications();
    return NextResponse.json({ ...r, demo: false }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
