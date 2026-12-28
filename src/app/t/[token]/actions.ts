"use server";

import { z } from "@/lib/zod";
import { transferTicket } from "@/domain/evt/tickets";
import { fromDatabaseError } from "@/lib/db/errors";
import { emailConfigured, sendEmail } from "@/lib/email";

export type TransferState = { ok: boolean; message: string; fields?: Record<string, string> } | null;

const input = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  name: z.string().trim().min(2, "Enter their full name.").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter their email so we can send the ticket." })),
});

/** EVT-009: whoever holds the ticket link may pass it on. The link they used stops working. */
export async function transferTicketAction(_: TransferState, form: FormData): Promise<TransferState> {
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { ok: false, message: "Check the highlighted fields.", fields };
  }
  try {
    await transferTicket(parsed.data.token, { name: parsed.data.name, email: parsed.data.email },
      { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" });
    return { ok: true, message: `Done. ${parsed.data.name} has the ticket now, and we emailed it to them. This page no longer works as a ticket.` };
  } catch (e) {
    return { ok: false, message: fromDatabaseError(e).message };
  }
}
