import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { kickNotifications } from "@/domain/ntf/kick";
import { applyForVacancy } from "@/domain/rec/recruitment";
import { applySchema } from "@/domain/rec/schema";
import { CV_MAX_BYTES, checkCv } from "@/lib/cv-file";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { emailConfigured, sendEmail } from "@/lib/email";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { makeReference } from "@/lib/reference";
import { getFileStore } from "@/lib/storage";

/** POST /api/jobs/apply (REC-101..105): multipart with `cv`. Idempotency-Key required. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    if (Number(request.headers.get("content-length") ?? 0) > CV_MAX_BYTES + 128 * 1024) {
      throw new DomainError("VALIDATION_FAILED", "Your CV is over 5 MB. Save it as a smaller PDF and try again.", { cv: "Over 5 MB." });
    }
    const form = await request.formData().catch(() => null);
    if (!form) throw new DomainError("VALIDATION_FAILED", "Fill in the form, then send it.");
    const text = (k: string) => { const v = form.get(k); return typeof v === "string" ? v : undefined; };
    const parsed = applySchema.safeParse({ vacancyId: text("vacancyId"), fullName: text("fullName"), email: text("email"), phone: text("phone") || undefined,
      location: text("location") ?? "", coverNote: text("coverNote") ?? "", consent: text("consent") });
    const fields: Record<string, string> = {};
    if (!parsed.success) for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
    const file = form.get("cv");
    const cv = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array(0);
    const check = checkCv(cv);
    if (!check.ok) fields.cv = check.message;
    if (!parsed.success || !check.ok) throw new DomainError("VALIDATION_FAILED", "Some details need another look.", fields);
    if (!databaseConfigured() && demoAllowed()) {
      return NextResponse.json({ reference: makeReference("JA"), demo: true }, { headers: { "x-request-id": requestId } });
    }
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const d = parsed.data;
    const r = await applyForVacancy({ vacancyId: d.vacancyId, fullName: d.fullName, email: d.email, phone: d.phone, location: d.location, coverNote: d.coverNote, cv, idempotencyKey: key },
      { store: getFileStore(), sendEmail: emailConfigured() ? sendEmail : async () => {}, origin });
    kickNotifications();
    return NextResponse.json({ ...r, demo: false }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
