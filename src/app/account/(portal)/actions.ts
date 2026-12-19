"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { payLinkForMyInvoice } from "@/domain/crm/portal";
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
