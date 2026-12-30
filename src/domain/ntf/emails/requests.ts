import type { EmailMessage } from "@/lib/email";
import { ACCOUNT_INVITE, PRIVATE_LINK, REASON, first, message } from "./shared";

/** D-072: the customer's copy of what they just sent. Every public request gets one, with its reference. */

export function cleaningRequestReceived(a: { to: string; name: string; reference: string; statusUrl: string; outOfArea: boolean }): EmailMessage {
  return message(a.to, `We have your cleaning request (${a.reference})`, {
    preheader: "A manager reviews it and sends your quote, usually within one working day.",
    unit: "Crystal Clean",
    status: { tone: "info", label: "Request received" },
    heading: `Thank you, ${first(a.name)}. We have your request.`,
    paragraphs: ["A manager reviews your request and sends you a clear quote, usually within one working day."],
    notice: a.outOfArea ? { tone: "warning", text: "Your address is outside our usual service areas. We will confirm whether we can reach you in your quote." } : undefined,
    facts: [["Reference", a.reference], ["Service", "Crystal Clean"]],
    steps: { title: "What happens next", items: ["We review your request and send a quote.", "You accept the quote and pay the deposit online.", "Your clean is booked and your team is assigned."] },
    cta: { label: "See my request", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: `Nothing is booked or charged until you accept the quote. ${PRIVATE_LINK}`,
    reason: REASON.request,
  });
}

export function engagementRequestReceived(a: {
  to: string; name: string; reference: string; unit: "speaking" | "compere"; eventName: string; statusUrl: string;
}): EmailMessage {
  const what = a.unit === "compere" ? "host" : "speak at";
  return message(a.to, `We have your request for Thelma (${a.reference})`, {
    preheader: "Thelma's team checks her diary and replies with a clear quote.",
    unit: a.unit === "compere" ? "Compere" : "Speaking",
    status: { tone: "info", label: "Request received" },
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: [`We have your request for Thelma to ${what} ${a.eventName}. Her team checks the date in her diary and replies with a clear quote.`],
    facts: [["Reference", a.reference], ["Event", a.eventName]],
    steps: { title: "What happens next", items: ["We check Thelma's diary for your date.", "You receive a quote with every line explained.", "You accept and pay the deposit, and the date is yours."] },
    cta: { label: "See my request", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: `The date is not held until you accept the quote and pay the deposit. ${PRIVATE_LINK}`,
    reason: REASON.request,
  });
}

export function productionBriefReceived(a: { to: string; name: string; reference: string; statusUrl: string }): EmailMessage {
  return message(a.to, `We have your production brief (${a.reference})`, {
    preheader: "The ThelmaSays Productions team reads every brief.",
    unit: "ThelmaSays Productions",
    status: { tone: "info", label: "Brief received" },
    heading: `Thank you, ${first(a.name)}. Your brief is in.`,
    paragraphs: ["The ThelmaSays Productions team reads every brief and replies with questions or a quote. You can add files or check progress from the link below."],
    facts: [["Reference", a.reference], ["Service", "ThelmaSays Productions"]],
    cta: { label: "See my brief", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: PRIVATE_LINK,
    reason: REASON.request,
  });
}

export function coachingEnquiryReceived(a: { to: string; name: string; reference: string; statusUrl: string }): EmailMessage {
  return message(a.to, `We have your coaching enquiry (${a.reference})`, {
    preheader: "Thelma's team will be in touch to arrange your session.",
    unit: "Coaching",
    status: { tone: "info", label: "Enquiry received" },
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: ["We have your coaching enquiry. Thelma's team will be in touch to arrange a time that works for you."],
    facts: [["Reference", a.reference], ["Service", "Coaching with Thelma"]],
    cta: { label: "See my enquiry", href: a.statusUrl },
    secondary: ACCOUNT_INVITE,
    footnote: PRIVATE_LINK,
    reason: REASON.request,
  });
}

/** REC-103: a candidate applied for a vacancy. */
export function jobApplicationReceived(a: { to: string; name: string; reference: string; role: string; accountUrl: string }): EmailMessage {
  return message(a.to, `Application received: ${a.role} (${a.reference})`, {
    preheader: "We read every application and tell you the outcome either way.",
    unit: "Recruitment Academy",
    status: { tone: "info", label: "Application received" },
    heading: `Thank you for applying, ${first(a.name)}.`,
    paragraphs: [`We have your application for ${a.role}. A recruiter reads every application, and we will email you at each step, whatever the outcome.`],
    facts: [["Reference", a.reference], ["Role", a.role]],
    steps: { title: "How it works", items: ["A recruiter reviews your CV.", "If you are shortlisted, we arrange an interview with you.", "We email you the outcome, either way."] },
    cta: { label: "Follow my application", href: a.accountUrl },
    footnote: "Sign in with this email address to see your application and withdraw it at any time.",
    reason: REASON.application,
  });
}

/** REC-001: an employer registered. Same answer for everyone, so the form never reveals who is registered. */
export function employerRegistered(a: { to: string; name: string; reference: string; organisation: string; accountUrl: string }): EmailMessage {
  return message(a.to, `We received your employer details (${a.reference})`, {
    preheader: "We check every employer before their vacancies go live, usually within 2 working days.",
    unit: "Recruitment Academy",
    status: { tone: "info", label: "Under review" },
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: [`We have the details for ${a.organisation}. We check every employer before their vacancies go live, usually within 2 working days, and email you as soon as you are verified.`],
    facts: [["Reference", a.reference], ["Organisation", a.organisation]],
    cta: { label: "Go to my account", href: a.accountUrl },
    footnote: "Once you are verified, sign in with this email to see your vacancies and the candidates we share with you.",
    reason: REASON.application,
  });
}

/** HHV-002: a HerHaven or programme application. */
export function programmeApplicationReceived(a: { to: string; name: string; reference: string; programme: string; cohort: string; unit: string; accountUrl: string }): EmailMessage {
  return message(a.to, `We received your application (${a.reference})`, {
    preheader: "A person reads every application. Expect a decision within 10 working days.",
    unit: a.unit,
    status: { tone: "info", label: "Application received" },
    heading: `Thank you for applying, ${first(a.name)}.`,
    paragraphs: [`We have your application to ${a.programme}, ${a.cohort}. A person reads every application, and we will email you when there is a decision, usually within 10 working days.`],
    facts: [["Reference", a.reference], ["Programme", a.programme], ["Cohort", a.cohort]],
    cta: { label: "Follow my application", href: a.accountUrl },
    footnote: "Sign in with this email address to see your application at any time.",
    reason: REASON.application,
  });
}

/** EVT-201: a vendor applied for a space. */
export function vendorApplicationReceived(a: { to: string; name: string; reference: string; business: string; event: string; host: string }): EmailMessage {
  return message(a.to, `Vendor application received (${a.reference})`, {
    preheader: "A person reviews every application. If approved, you get a pay link for your space.",
    unit: a.host,
    status: { tone: "info", label: "Application received" },
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: [`We have your application for ${a.business} to sell at ${a.event}. A person reviews every application.`],
    facts: [["Reference", a.reference], ["Business", a.business], ["Event", a.event]],
    steps: { title: "What happens next", items: ["We review your application and products.", "If approved, we email a pay link for your space.", "Pay within 72 hours and the space is yours."] },
    reason: REASON.application,
  });
}

/** WEB-008: double opt-in for the newsletter. */
export function newsletterConfirm(a: { to: string; confirmUrl: string; unsubscribeUrl: string }): EmailMessage {
  return message(a.to, "Confirm your letters from Thelma", {
    preheader: "One tap to confirm. One useful email a month.",
    heading: "One tap to confirm.",
    paragraphs: ["Tap the button to confirm you want letters from Thelma Benson. One useful email a month, and you can leave with one tap."],
    cta: { label: "Yes, send me the letters", href: a.confirmUrl },
    footnote: "Did not ask for this? Ignore this email and nothing happens. You will not hear from us again.",
    reason: REASON.account,
    unsubscribe: a.unsubscribeUrl,
  });
}

/** D-078: the team replied in a website chat and the visitor has not seen it yet. One email per burst of replies. */
export function chatReply(a: { to: string; name: string; reference: string; author: string; preview: string; chatUrl: string }): EmailMessage {
  return message(a.to, `New reply to your message (${a.reference})`, {
    preheader: a.preview || "Open the chat to read it and reply.",
    status: { tone: "info", label: "New reply" },
    heading: `${a.author} replied, ${first(a.name)}.`,
    paragraphs: a.preview ? [`“${a.preview}”`, "Open the chat to read the whole reply and answer. You can send photos, documents and voice notes too."]
      : ["Open the chat to read it and answer. You can send photos, documents and voice notes too."],
    facts: [["Reference", a.reference]],
    cta: { label: "Open my chat", href: a.chatUrl },
    footnote: PRIVATE_LINK,
    reason: "You are getting this email because you started a chat on the ThelmaSays website.",
  });
}
