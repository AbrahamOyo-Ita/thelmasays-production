import type { EmailMessage } from "@/lib/email";
import { ACCOUNT_INVITE, HELP, REASON, first, message } from "./shared";

/** Receipts and every other money email. Amounts come from the server, already formatted at the edge. */

export function paymentReceived(a: { to: string; name: string; amount: string; invoiceNumber: string; unit: string; invoiceUrl: string; method?: "card" | "transfer"; paidOn?: string; balance?: string | null }): EmailMessage {
  const by = a.method === "transfer" ? "bank transfer" : "card payment";
  return message(a.to, `Payment confirmed: ${a.amount} for ${a.invoiceNumber}`, {
    preheader: `${a.unit} has your payment. Keep this email as your receipt.`,
    unit: a.unit,
    status: { tone: "success", label: "Paid" },
    heading: `Payment confirmed. Thank you, ${first(a.name)}.`,
    paragraphs: [`${a.unit} has received your ${by} of ${a.amount}. Keep this email as your receipt.`],
    items: {
      lines: [{ label: `Payment by ${by}`, detail: a.paidOn ? `Received ${a.paidOn}` : undefined, amount: a.amount }],
      totals: a.balance ? [["Paid", a.amount], ["Left to pay", a.balance]] : [["Paid", a.amount]],
    },
    facts: [["Invoice", a.invoiceNumber], ["Paid to", a.unit]],
    cta: { label: "See my invoice", href: a.invoiceUrl },
    secondary: ACCOUNT_INVITE,
    footnote: "Did not make this payment? Reply to this email straight away.",
    reason: REASON.payment,
  });
}

/** FND-PAY-10: the customer uploaded a transfer receipt. */
export function transferReceiptReceived(a: { to: string; name: string; amount: string; invoiceNumber: string; unit: string; reference: string; invoiceUrl: string }): EmailMessage {
  return message(a.to, `We have your transfer receipt for ${a.invoiceNumber}`, {
    preheader: "A person checks it against the bank, then we email you.",
    unit: a.unit,
    status: { tone: "info", label: "Being checked" },
    heading: `Thank you, ${first(a.name)}. Your receipt is in.`,
    paragraphs: [`We have your receipt for ${a.amount}. A person checks it against the bank account, then we email you as soon as it is confirmed. Anything it is holding for you stays held while we check.`],
    facts: [["Amount", a.amount], ["Invoice", a.invoiceNumber], ["Transfer reference", a.reference]],
    cta: { label: "See my invoice", href: a.invoiceUrl },
    footnote: HELP,
    reason: REASON.payment,
  });
}

export function transferRejected(a: { to: string; name: string; unit: string; invoiceNumber: string; reason: string; invoiceUrl: string }): EmailMessage {
  return message(a.to, `We could not confirm your transfer for ${a.invoiceNumber}`, {
    preheader: "Upload a clearer receipt or pay again from the same page.",
    unit: a.unit,
    status: { tone: "danger", label: "Not confirmed" },
    heading: `We could not confirm your transfer, ${first(a.name)}.`,
    paragraphs: [`${a.unit} could not match the transfer you uploaded for ${a.invoiceNumber} to a payment in the bank account.`],
    notice: { tone: "warning", text: `Reason: ${a.reason}` },
    cta: { label: "Upload a new receipt or pay", href: a.invoiceUrl },
    footnote: `Think this is a mistake? Reply to this email with your bank's transfer reference. ${HELP}`,
    reason: REASON.payment,
  });
}

/** FND-PAY-09. */
export function refundUpdate(a: { to: string; name: string; unit: string; amount: string; invoiceNumber: string; stage: "approved" | "succeeded"; invoiceUrl: string | null }): EmailMessage {
  const sent = a.stage === "succeeded";
  return message(a.to, sent ? `Refund sent: ${a.amount} for ${a.invoiceNumber}` : `Refund approved: ${a.amount} for ${a.invoiceNumber}`, {
    preheader: sent ? "Your refund is on its way back to you." : "Your refund is approved and being processed.",
    unit: a.unit,
    status: { tone: sent ? "success" : "info", label: sent ? "Refund sent" : "Refund approved" },
    heading: sent ? `Your refund is on its way, ${first(a.name)}.` : `Your refund is approved, ${first(a.name)}.`,
    paragraphs: [sent
      ? `${a.unit} has sent your refund of ${a.amount} back to the card or account you paid from. How long it takes to show depends on your bank.`
      : `${a.unit} has approved a refund of ${a.amount}. We email you again the moment it is sent.`],
    facts: [["Refund", a.amount], ["Invoice", a.invoiceNumber]],
    cta: a.invoiceUrl ? { label: "See my invoice", href: a.invoiceUrl } : undefined,
    footnote: HELP,
    reason: REASON.payment,
  });
}

/** ENG-104: a production milestone invoice, or any invoice staff issue for a customer. */
export function invoiceIssued(a: { to: string; name: string; unit: string; invoiceNumber: string; amount: string; what: string; dueOn: string | null; payUrl: string }): EmailMessage {
  return message(a.to, `Invoice ${a.invoiceNumber}: ${a.amount}`, {
    preheader: `${a.what}. Pay online by card or bank transfer.`,
    unit: a.unit,
    status: { tone: "warning", label: "Payment due" },
    heading: `Your invoice from ${a.unit}`,
    paragraphs: [`Hello ${first(a.name)}, here is your invoice for ${a.what}. Pay online by card, or by bank transfer and upload the receipt on the same page.`],
    items: { lines: [{ label: a.what, amount: a.amount }], totals: [["Amount due", a.amount]] },
    facts: [["Invoice", a.invoiceNumber], ...(a.dueOn ? [["Due", a.dueOn] as [string, string]] : [])],
    cta: { label: `Pay ${a.amount}`, href: a.payUrl },
    footnote: HELP,
    reason: REASON.payment,
  });
}
