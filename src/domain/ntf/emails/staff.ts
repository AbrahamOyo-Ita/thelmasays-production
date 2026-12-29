import type { EmailMessage } from "@/lib/email";
import { REASON, message } from "./shared";

/** Team emails: invitations, the transfer check and the morning digest. Sign-in emails: src/lib/auth-email-content.ts. */

export function staffInvite(a: { to: string; inviter: string | null; role: string; where: string; link: string }): EmailMessage {
  return message(a.to, "You are invited to join the ThelmaSays team", {
    preheader: `Join ThelmaSays Business as ${a.role}.`,
    status: { tone: "info", label: "Invitation" },
    heading: "You are invited to the team.",
    paragraphs: [`${a.inviter ?? "The ThelmaSays team"} has invited you to join ThelmaSays Business as ${a.role} for ${a.where}.`],
    steps: { title: "Getting started", items: ["Accept the invitation and create your password.", "Turn on two-step sign-in if your role asks for it.", "Install the admin app on your phone for alerts."] },
    cta: { label: "Accept my invitation", href: a.link },
    footnote: `This link works for 72 hours and only for ${a.to}. Did not expect this email? You can ignore it.`,
    reason: REASON.staff,
  });
}

export function transferNeedsReview(a: { to: string; unit: string; invoiceNumber: string; amount: string; reference: string; reviewUrl: string }): EmailMessage {
  return message(a.to, `Receipt uploaded: ${a.amount} for ${a.invoiceNumber}`, {
    preheader: "Check your bank app before you approve.",
    unit: a.unit,
    status: { tone: "warning", label: "Needs your review" },
    heading: "A transfer receipt needs checking.",
    paragraphs: [`A customer uploaded a bank transfer receipt for ${a.invoiceNumber}. They say they sent ${a.amount}. Check your bank app before you approve.`],
    facts: [["Claimed", a.amount], ["Invoice", a.invoiceNumber], ["Transfer reference", a.reference]],
    cta: { label: "Review the receipt", href: a.reviewUrl },
    footnote: "Nothing counts as paid until you approve it.",
    reason: REASON.staff,
  });
}

export function morningDigest(a: { to: string; rows: { unit_name: string; title: string }[]; origin: string }): EmailMessage {
  const byUnit = new Map<string, string[]>();
  for (const r of a.rows) byUnit.set(r.unit_name, [...(byUnit.get(r.unit_name) ?? []), r.title]);
  const n = a.rows.length;
  return message(a.to, `Your morning update: ${n} ${n === 1 ? "item" : "items"}`, {
    preheader: "What came in while notifications were quiet.",
    heading: "Good morning.",
    paragraphs: ["Here is what came in while notifications were quiet."],
    groups: [...byUnit].map(([title, items]) => ({ title, items })),
    cta: { label: "Open my inbox", href: `${a.origin}/admin/inbox` },
    footnote: "Change quiet hours in Settings, Notifications.",
    reason: REASON.staff,
  });
}
