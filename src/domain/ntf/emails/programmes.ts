import type { EmailMessage } from "@/lib/email";
import { formatDate, formatTime } from "@/lib/time";
import { HELP, REASON, first, message } from "./shared";

/** Training (TRN-001 to TRN-006) and HerHaven (HHV-002 to HHV-004). */

export type CohortFacts = { unit: string; programme: string; cohort: string; startsOn: string };

export type RegistrationStatusMail = "held" | "offered" | "confirmed" | "waitlisted";

export function registrationUpdate(a: { to: string; name: string | null; status: RegistrationStatusMail; reference: string; c: CohortFacts; payUrl: string | null; holdUntil: Date | null; fee: string | null }): EmailMessage {
  const what = `${a.c.programme}, ${a.c.cohort}`;
  const hello = a.name ? `, ${first(a.name)}` : "";
  const facts: [string, string][] = [["Reference", a.reference], ["Programme", a.c.programme], ["Cohort", a.c.cohort], ["Starts", a.c.startsOn]];
  const until = a.holdUntil ? `${formatDate(a.holdUntil)} at ${formatTime(a.holdUntil)}` : null;
  const pay = a.payUrl ? { label: a.fee ? `Pay ${a.fee}` : "Pay and keep my seat", href: a.payUrl } : undefined;
  if (a.status === "held") {
    return message(a.to, `Your seat is held (${a.reference})`, {
      preheader: `Pay to keep your seat on ${what}.`, unit: a.c.unit, status: { tone: "warning", label: "Seat held" },
      heading: `Your seat is held${hello}.`,
      paragraphs: [`We are holding your seat on ${what}. Pay from the button below to keep it.`],
      notice: { tone: "warning", text: until ? `Held until ${until}. After that the seat goes to the next person.` : "Held for a short time only." },
      facts, cta: pay, footnote: `Paying by bank transfer? Upload your receipt on the same page and the seat stays yours while we confirm it. ${HELP}`, reason: REASON.application,
    });
  }
  if (a.status === "offered") {
    return message(a.to, `A seat opened for you (${a.reference})`, {
      preheader: `A seat on ${what} is yours for 24 hours.`, unit: a.c.unit, status: { tone: "warning", label: "Seat offered" },
      heading: `Good news${hello}: a seat opened.`,
      paragraphs: [`A seat opened on ${what}, and it is yours if you want it.`],
      notice: { tone: "warning", text: until ? `It is yours until ${until}. After that it goes to the next person on the waitlist.` : "It is yours for 24 hours." },
      facts, cta: pay, footnote: HELP, reason: REASON.application,
    });
  }
  if (a.status === "confirmed") {
    return message(a.to, `You are registered (${a.reference})`, {
      preheader: `Your place on ${what} is confirmed.`, unit: a.c.unit, status: { tone: "success", label: "Registered" },
      heading: `You are in${hello}.`,
      paragraphs: [`Your place on ${what} is confirmed. We will send joining details before the start.`],
      facts, footnote: HELP, reason: REASON.application,
    });
  }
  return message(a.to, `You are on the waitlist (${a.reference})`, {
    preheader: `${what} is full for now.`, unit: a.c.unit, status: { tone: "neutral", label: "Waitlist" },
    heading: `You are on the waitlist${hello}.`,
    paragraphs: [`${what} is full for now. You are on the waitlist, and we email you the moment a seat opens.`],
    facts, footnote: HELP, reason: REASON.application,
  });
}

/** TRN-005: a certificate anyone can check. */
export function certificateIssued(a: { to: string; name: string; unit: string; programme: string; number: string; verifyUrl: string; accountUrl: string }): EmailMessage {
  return message(a.to, `Your certificate: ${a.programme}`, {
    preheader: `Congratulations. Certificate ${a.number} is ready.`,
    unit: a.unit,
    status: { tone: "success", label: "Certificate issued" },
    heading: `Congratulations, ${first(a.name)}.`,
    paragraphs: [`You have completed ${a.programme}, and your certificate is ready. Anyone you share it with, such as an employer, can check it is genuine on our verification page.`],
    facts: [["Certificate", a.number], ["Programme", a.programme], ["Awarded to", a.name]],
    cta: { label: "View my certificate", href: a.verifyUrl },
    secondary: { lead: "Keep every certificate in one place:", label: "Open my account", href: a.accountUrl },
    footnote: HELP,
    reason: REASON.application,
  });
}

export type ApplicationDecision = "accepted" | "waitlisted" | "declined";

/** HHV-003 decisions; an accepted paid place carries its pay link (HHV-004). */
export function applicationDecision(a: { to: string; name: string | null; decision: ApplicationDecision; reference: string; c: CohortFacts; payUrl: string | null }): EmailMessage {
  const what = `${a.c.programme}, ${a.c.cohort}`;
  const hello = a.name ? `, ${first(a.name)}` : "";
  const facts: [string, string][] = [["Reference", a.reference], ["Programme", a.c.programme], ["Cohort", a.c.cohort], ["Starts", a.c.startsOn]];
  if (a.decision === "accepted") {
    return message(a.to, `You are accepted (${a.reference})`, {
      preheader: a.payUrl ? `Pay to confirm your place on ${what}.` : `Welcome to ${what}.`,
      unit: a.c.unit, status: { tone: "success", label: "Accepted" },
      heading: `Congratulations${hello}. You are in.`,
      paragraphs: [`You are accepted to ${what}.`, a.payUrl ? "Your place is confirmed once the fee is paid." : "We will send joining details before the start."],
      notice: a.payUrl ? { tone: "info", text: "The pay link works for 7 days." } : undefined,
      facts, cta: a.payUrl ? { label: "Pay and confirm my place", href: a.payUrl } : undefined,
      footnote: a.payUrl ? `If you pay by bank transfer, upload your receipt on the same page. ${HELP}` : HELP, reason: REASON.application,
    });
  }
  if (a.decision === "waitlisted") {
    return message(a.to, `You are on the waitlist (${a.reference})`, {
      preheader: "All places are taken for now.", unit: a.c.unit, status: { tone: "neutral", label: "Waitlist" },
      heading: `You are on the waitlist${hello}.`,
      paragraphs: [`Thank you for applying to ${what}. All places are taken for now, so you are on the waitlist. We will email you if a place opens.`],
      facts, footnote: HELP, reason: REASON.application,
    });
  }
  return message(a.to, `An update on your application (${a.reference})`, {
    preheader: "Thank you for applying.", unit: a.c.unit, status: { tone: "neutral", label: "Not this time" },
    heading: `Thank you for applying${hello}.`,
    paragraphs: [`We are not able to offer you a place on ${what} this time. Future cohorts are listed on our HerHaven page, and we would be glad to see you apply again.`],
    facts: [["Reference", a.reference]], reason: REASON.application,
  });
}

/** HHV-004: the billing step ran later (cron), so the pay link follows on its own. */
export function placeFeeDue(a: { to: string; reference: string; unit: string; payUrl: string }): EmailMessage {
  return message(a.to, `Confirm your place (${a.reference})`, {
    preheader: "Your place is confirmed once the fee is paid.",
    unit: a.unit,
    status: { tone: "warning", label: "Payment due" },
    heading: "Confirm your place.",
    paragraphs: ["Your place is confirmed once the fee is paid. If you pay by bank transfer, upload your receipt on the pay page."],
    notice: { tone: "info", text: "The pay link works for 7 days." },
    facts: [["Reference", a.reference]],
    cta: { label: "Pay and confirm my place", href: a.payUrl },
    footnote: HELP,
    reason: REASON.application,
  });
}
