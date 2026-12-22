import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { kickNotifications } from "@/domain/ntf/kick";
import { registerEmployer } from "@/domain/rec/recruitment";
import { employerSchema } from "@/domain/rec/schema";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { emailConfigured, sendEmail } from "@/lib/email";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";

/** POST /api/jobs/employers (REC-001): JSON. The answer is the same whether or not the organisation is known. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    const body = await request.json().catch(() => null);
    const parsed = employerSchema.safeParse(body ?? {});
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
      throw new DomainError("VALIDATION_FAILED", "Some details need another look.", fields);
    }
    if (!databaseConfigured() && demoAllowed()) return NextResponse.json({ ok: true, demo: true });
    const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
    await registerEmployer({ ...parsed.data, idempotencyKey: key }, { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin });
    kickNotifications();
    return NextResponse.json({ ok: true, demo: false }, { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
