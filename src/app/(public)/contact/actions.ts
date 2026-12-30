"use server";

import { cookies, headers } from "next/headers";
import { z } from "@/lib/zod";
import { CHAT_COOKIE, CHAT_COOKIE_MAX_AGE, startConversation } from "@/domain/crm/messages";
import { CHAT_TOPICS } from "@/domain/crm/chat-types";
import { kickNotifications } from "@/domain/ntf/kick";
import { fromDatabaseError } from "@/lib/db/errors";
import { normalizeNgPhone } from "@/lib/phone";

export type StartChatResult = { ok: true } | { ok: false; message: string; fields: Record<string, string> };

const schema = z.object({
  topic: z.enum(CHAT_TOPICS.map((t) => t.key) as [string, ...string[]], { error: "Choose what you need help with." }),
  name: z.string().trim().min(2, "Enter your name.").max(120, "Use a shorter name."),
  email: z.string().trim().toLowerCase().max(200).refine((v) => !v || z.email().safeParse(v).success, "Enter a valid email address, like you@example.com."),
  phone: z.string().trim().max(30),
  message: z.string().trim().min(1, "Tell us what you need.").max(4000, "That message is too long. Shorten it a little."),
  idempotencyKey: z.uuid(),
  website: z.string().max(0).optional(),
});

/** D-078: starts a website chat and puts its private token in an httpOnly cookie. The page then opens /chat. */
export async function startChatAction(input: unknown): Promise<StartChatResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
    if (fields.website) return { ok: false, message: "Something went wrong. Refresh the page and try again.", fields: {} };
    return { ok: false, message: "Some details need another look.", fields };
  }
  const d = parsed.data;
  let phone: string | null = null;
  if (d.phone) {
    const p = normalizeNgPhone(d.phone);
    if (!p.ok) return { ok: false, message: "Some details need another look.", fields: { phone: "Enter a phone number like 0803 123 4567." } };
    phone = p.e164;
  }
  if (!d.email && !phone) return { ok: false, message: "Some details need another look.", fields: { email: "Add an email or a phone number, so we can reply if you leave." } };
  try {
    const r = await startConversation({ topic: d.topic, name: d.name, email: d.email || null, phone, body: d.message, idempotencyKey: d.idempotencyKey });
    const https = ((await headers()).get("x-forwarded-proto") ?? "").includes("https") || process.env.NODE_ENV === "production";
    (await cookies()).set(CHAT_COOKIE, r.token, { httpOnly: true, secure: https, sameSite: "lax", path: "/", maxAge: CHAT_COOKIE_MAX_AGE });
    kickNotifications();
    return { ok: true };
  } catch (error) {
    const e = fromDatabaseError(error);
    if (e.code === "VALIDATION_FAILED") return { ok: false, message: e.message, fields: {} };
    console.error("chat start failed", e.code);
    return { ok: false, message: "We could not start the chat just now. Try again in a minute, or use WhatsApp or email below.", fields: {} };
  }
}
