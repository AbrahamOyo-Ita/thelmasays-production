"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { payLinkForMyInvoice } from "@/domain/crm/portal";
import { resendMyTickets } from "@/domain/evt/tickets";
import { withdrawMyApplication } from "@/domain/ops/herhaven";
import { withdrawMyApplication as withdrawJobApplication } from "@/domain/rec/recruitment";
import { kickNotifications } from "@/domain/ntf/kick";
import { markCustomerInboxRead } from "@/domain/ntf/inbox";
import { getCustomerSession } from "@/lib/auth/customer";
import { DomainError } from "@/lib/db/errors";
import { emailConfigured, sendEmail } from "@/lib/email";

/** "Pay now": issue a fresh private link for the customer's own invoice and go to the pay page. Amounts come from the invoice. */
export async function payInvoiceAction(form: FormData): Promise<void> {
  const s = await getCustomerSession();
  if (s.mode !== "live") redirect("/account");
  const id = z.uuid().safeParse(form.get("invoiceId"));
  if (!id.success) redirect("/account?pay=missing");
  let path: string;
  try {
    path = await payLinkForMyInvoice(s.actor, id.data);
  } catch (e) {
    if (e instanceof DomainError) redirect(`/account?pay=${e.code === "INVOICE_SETTLED" ? "settled" : "missing"}`);
    throw e;
  }
  redirect(path);
}

export async function markAccountInboxReadAction(): Promise<void> {
  const s = await getCustomerSession();
  if (s.mode !== "live") return;
  await markCustomerInboxRead(s.actor);
  revalidatePath("/account", "layout");
}

/** HHV-003: the applicant may withdraw. A paid place cannot be withdrawn here (the database says so). */
export async function withdrawApplicationAction(form: FormData): Promise<void> {
  const s = await getCustomerSession();
  if (s.mode !== "live") redirect("/account");
  const ref = z.string().regex(/^[A-Z]{2,3}-[2-9A-Z]{5}$/).safeParse(form.get("reference"));
  if (!ref.success) redirect("/account?withdraw=failed");
  try {
    await withdrawMyApplication(s.actor, ref.data);
  } catch (e) {
    if (e instanceof DomainError) redirect("/account?withdraw=failed");
    throw e;
  }
  kickNotifications();
  revalidatePath("/account", "layout");
  redirect("/account?withdraw=done");
}

/** EVT-005: send my tickets again with fresh codes. Earlier QR codes stop working. */
export async function resendMyTicketsAction(form: FormData): Promise<void> {
  const s = await getCustomerSession();
  if (s.mode !== "live") redirect("/account");
  const id = z.uuid().safeParse(form.get("orderId"));
  if (!id.success) redirect("/account?tickets=failed");
  let n = 0;
  try {
    n = await resendMyTickets(s.actor, id.data, { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin: process.env.NEXT_PUBLIC_SITE_URL ?? "" });
  } catch (e) {
    if (e instanceof DomainError) redirect("/account?tickets=failed");
    throw e;
  }
  redirect(n ? "/account?tickets=sent" : "/account?tickets=failed");
}

/** REC-105: the candidate withdraws their own job application. */
export async function withdrawJobApplicationAction(form: FormData): Promise<void> {
  const s = await getCustomerSession();
  if (s.mode !== "live") redirect("/account");
  const id = z.uuid().safeParse(form.get("applicationId"));
  if (!id.success) redirect("/account?withdraw=failed");
  try {
    await withdrawJobApplication(s.actor, id.data);
  } catch (e) {
    if (e instanceof DomainError) redirect("/account?withdraw=failed");
    throw e;
  }
  revalidatePath("/account", "layout");
  redirect("/account?withdraw=done");
}
