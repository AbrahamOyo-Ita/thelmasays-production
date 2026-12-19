"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { payLinkForMyInvoice } from "@/domain/crm/portal";
import { withdrawMyApplication } from "@/domain/ops/herhaven";
import { kickNotifications } from "@/domain/ntf/kick";
import { markCustomerInboxRead } from "@/domain/ntf/inbox";
import { getCustomerSession } from "@/lib/auth/customer";
import { DomainError } from "@/lib/db/errors";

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
