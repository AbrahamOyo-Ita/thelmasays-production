import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { applyToCohort } from "@/domain/ops/herhaven";
import { registrationSchema } from "@/domain/ops/training-schema";
import { kickNotifications } from "@/domain/ntf/kick";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { emailConfigured, sendEmail } from "@/lib/email";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { RECEIPT_MAX_BYTES } from "@/lib/receipt-file";
import { makeReference } from "@/lib/reference";
import { getFileStore } from "@/lib/storage";

const applicant = registrationSchema.pick({ cohortId: true, fullName: true, email: true, phone: true });

/**
 * POST /api/herhaven/applications (HHV-002): multipart, because questions may ask for files.
 * Answers arrive as `a:<question id>`, files as `f:<question id>`. The database checks them against the form.
 */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    if (Number(request.headers.get("content-length") ?? 0) > 2 * RECEIPT_MAX_BYTES + 128 * 1024) {
      throw new DomainError("VALIDATION_FAILED", "Your files are too large. Each must be under 4 MB.");
    }
    const form = await request.formData().catch(() => null);
    if (!form) throw new DomainError("VALIDATION_FAILED", "Fill in the form, then send it.");
    const base = applicant.safeParse({ cohortId: form.get("cohortId"), fullName: form.get("fullName"), email: form.get("email"), phone: form.get("phone") || undefined });
    if (!base.success) {
      const fields: Record<string, string> = {};
      for (const i of base.error.issues) fields[String(i.path[0])] ??= i.message;
      throw new DomainError("VALIDATION_FAILED", "Some details need another look.", fields);
    }
    const answers: { id: string; value: string }[] = [];
    const files: { id: string; bytes: Uint8Array }[] = [];
    for (const [k, v] of form.entries()) {
      if (k.startsWith("a:") && typeof v === "string") answers.push({ id: k.slice(2), value: v.slice(0, 3000) });
      if (k.startsWith("f:") && v instanceof File && v.size > 0) {
        if (files.length >= 2) continue;
        files.push({ id: k.slice(2), bytes: new Uint8Array(await v.arrayBuffer()) });
      }
    }

    if (!databaseConfigured() && demoAllowed()) {
      return NextResponse.json({ reference: makeReference("HH"), replay: false, demo: true }, { headers: { "x-request-id": requestId } });
    }
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const r = await applyToCohort(
      { ...base.data, phone: base.data.phone ?? null, idempotencyKey: key, answers, files },
      { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin, store: getFileStore() },
    );
    kickNotifications();
    return NextResponse.json({ ...r, demo: false }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
