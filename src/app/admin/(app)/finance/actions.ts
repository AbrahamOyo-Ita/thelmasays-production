"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { isRecentAuth, SIGN_IN, withNext } from "@/lib/auth/gate";
import { DomainError, fromDatabaseError } from "@/lib/db/errors";
import { sendEmail } from "@/lib/email";
import { parseNairaInput } from "@/lib/money";
import { approveTransfer, issuePayLink, rejectTransfer, saveBankAccount } from "@/domain/fin/bank-transfers";
import { kickTickets } from "@/domain/evt/kick";
import { kickNotifications } from "@/domain/ntf/kick";

export type FinanceState = { ok: boolean; message: string; fields?: Record<string, string>; link?: string; at: number } | null;
const fail = (message: string, fields?: Record<string, string>): FinanceState => ({ ok: false, message, fields, at: Date.now() });

async function live() {
  const s = await getStaffSession();
  if (s.mode !== "live") throw new DomainError("UNAUTHENTICATED", "Sign in with a staff account first.");
  return s.actor;
}
async function origin() {
  return (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
}

const approveInput = z.object({
  id: z.uuid(),
  amount: z.string().trim().min(1, "Enter the amount that reached the account."),
  receivedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date the money arrived."),
  bankReference: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

/** D-034: the amount is typed by staff from the bank app; the receipt is only evidence. Re-auth within 10 minutes. */
export async function approveTransferAction(_: FinanceState, form: FormData): Promise<FinanceState> {
  const parsed = approveInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const kobo = parseNairaInput(parsed.data.amount);
  if (kobo === null) return fail("Check the highlighted fields.", { amount: "Enter the amount in naira, like 60,000." });
  const session = await getStaffSession();
  if (session.mode !== "live") return fail("Sign in with a staff account first.");
  const actor = session.actor;
  // Money approvals need a sign-in within the last 10 minutes (FND-ID-06).
  if (!isRecentAuth(actor.authenticatedAt, Date.now())) redirect(withNext(SIGN_IN, `/admin/finance/transfers/${parsed.data.id}`));
  try {
    const r = await approveTransfer(
      actor,
      { id: parsed.data.id, receivedKobo: kobo, receivedOn: parsed.data.receivedOn, bankReference: parsed.data.bankReference || null, note: parsed.data.note || null },
      { sendEmail, origin: await origin() },
    );
    kickNotifications();
    kickTickets();
    revalidatePath("/admin/finance");
    revalidatePath("/admin");
    const extra = r.excessKobo > 0n ? " More than was owed arrived: the extra is waiting in payment exceptions." : "";
    return { ok: true, message: `Payment confirmed. The customer has been emailed.${extra}`, at: Date.now() };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

export async function rejectTransferAction(_: FinanceState, form: FormData): Promise<FinanceState> {
  const id = z.uuid().safeParse(form.get("id"));
  const reason = String(form.get("reason") ?? "").trim();
  if (!id.success) return fail("Transfer not found.");
  if (reason.length < 3) return fail("Tell the customer why.", { reason: "Say what you could not find, so they know what to do next." });
  try {
    await rejectTransfer(await live(), { id: id.data, reason }, { sendEmail, origin: await origin() });
    kickNotifications();
    revalidatePath("/admin/finance");
    return { ok: true, message: "Marked as not confirmed. The customer has been emailed the reason.", at: Date.now() };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

export async function payLinkAction(_: FinanceState, form: FormData): Promise<FinanceState> {
  const number = String(form.get("number") ?? "").trim();
  try {
    const link = await issuePayLink(await live(), number, await origin());
    return { ok: true, message: "Link ready. Send it to the customer: it works for 90 days.", link, at: Date.now() };
  } catch (error) {
    const e = fromDatabaseError(error);
    return fail(e.message, e.fields);
  }
}

const accountInput = z.object({
  unit: z.union([z.uuid(), z.literal("all")], { message: "Choose who uses this account." }),
  bank: z.string().trim().min(2, "Enter the bank name.").max(80),
  name: z.string().trim().min(2, "Enter the account name exactly as the bank shows it.").max(120),
  number: z.string().trim().regex(/^\d{10}$/, "Enter the 10-digit account number."),
});

export async function saveBankAccountAction(_: FinanceState, form: FormData): Promise<FinanceState> {
  const parsed = accountInput.safeParse({ ...Object.fromEntries(form), number: String(form.get("number") ?? "").replace(/\s/g, "") });
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  try {
    const d = parsed.data;
    await saveBankAccount(await live(), { id: null, unitId: d.unit === "all" ? null : d.unit, bank: d.bank, name: d.name, number: d.number, active: true });
    revalidatePath("/admin/settings/bank-accounts");
    return { ok: true, message: "Bank account added. Customers see it on their pay links now.", at: Date.now() };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

export async function toggleBankAccountAction(form: FormData): Promise<void> {
  const parsed = z.object({ id: z.uuid(), unit: z.string(), bank: z.string(), name: z.string(), number: z.string(), active: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return;
  const d = parsed.data;
  await saveBankAccount(await live(), { id: d.id, unitId: d.unit || null, bank: d.bank, name: d.name, number: d.number, active: d.active === "true" });
  revalidatePath("/admin/settings/bank-accounts");
}
