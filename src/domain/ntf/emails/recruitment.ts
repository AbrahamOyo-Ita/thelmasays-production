import type { EmailMessage } from "@/lib/email";
import { HELP, REASON, first, message, when } from "./shared";

/** REC-1xx and REC-2xx: candidates hear at every step, whatever the outcome. Employers hear when verified. */

export type StageMail = "shortlisted" | "interview" | "offer" | "placed" | "rejected";

export function applicationStage(a: { to: string; name: string; reference: string; role: string; stage: StageMail; interviewAt: Date | null; accountUrl: string }): EmailMessage {
  const facts: [string, string][] = [["Reference", a.reference], ["Role", a.role]];
  const base = { unit: "Recruitment Academy", reason: REASON.application } as const;
  if (a.stage === "shortlisted") {
    return message(a.to, `You are shortlisted: ${a.role}`, {
      ...base, preheader: "A recruiter will be in touch about the next step.", status: { tone: "success", label: "Shortlisted" },
      heading: `Good news, ${first(a.name)}.`,
      paragraphs: [`You are shortlisted for ${a.role}. A recruiter will be in touch about the next step, usually an interview.`],
      facts, cta: { label: "Follow my application", href: a.accountUrl }, footnote: HELP,
    });
  }
  if (a.stage === "interview") {
    return message(a.to, `Interview: ${a.role}`, {
      ...base, preheader: a.interviewAt ? `${when(a.interviewAt)}.` : "Your interview is being arranged.", status: { tone: "info", label: "Interview" },
      heading: `Your interview, ${first(a.name)}.`,
      paragraphs: [a.interviewAt ? `Your interview for ${a.role} is on ${when(a.interviewAt)}. Details are in your account.` : `You are invited to interview for ${a.role}. A recruiter will confirm the time with you.`],
      facts: a.interviewAt ? [...facts, ["When", when(a.interviewAt)]] : facts,
      cta: { label: "See interview details", href: a.accountUrl }, footnote: `Need a different time? Reply to this email as early as you can. ${HELP}`,
    });
  }
  if (a.stage === "offer") {
    return message(a.to, `An offer for you: ${a.role}`, {
      ...base, preheader: "A recruiter will walk you through the offer.", status: { tone: "success", label: "Offer" },
      heading: `Congratulations, ${first(a.name)}.`,
      paragraphs: [`The employer would like to offer you ${a.role}. A recruiter will contact you with the details and help you through the next steps.`],
      facts, cta: { label: "See my application", href: a.accountUrl }, footnote: HELP,
    });
  }
  if (a.stage === "placed") {
    return message(a.to, `Welcome to your new role: ${a.role}`, {
      ...base, preheader: "You are placed. Congratulations.", status: { tone: "success", label: "Placed" },
      heading: `You are placed, ${first(a.name)}.`,
      paragraphs: [`Congratulations on your new role as ${a.role}. Thank you for trusting Recruitment Academy with your search. We wish you every success.`],
      facts, footnote: HELP,
    });
  }
  return message(a.to, `An update on your application: ${a.role}`, {
    ...base, preheader: "Thank you for applying.", status: { tone: "neutral", label: "Not this time" },
    heading: `Thank you for applying, ${first(a.name)}.`,
    paragraphs: [`We will not be taking your application for ${a.role} further this time. We keep an eye out for roles that suit you, and new vacancies are always on our jobs page.`],
    facts, cta: { label: "See open jobs", href: a.accountUrl.replace(/\/account$/, "/jobs") },
  });
}

export function employerDecision(a: { to: string; name: string; organisation: string; reference: string; verified: boolean; accountUrl: string }): EmailMessage {
  if (a.verified) {
    return message(a.to, `You are verified: ${a.organisation}`, {
      unit: "Recruitment Academy", preheader: "You can now send vacancies and see shared candidates.", status: { tone: "success", label: "Verified" },
      heading: `Welcome aboard, ${first(a.name)}.`,
      paragraphs: [`${a.organisation} is verified with Recruitment Academy. Sign in with this email to send vacancies and see the candidates we share with you.`],
      facts: [["Reference", a.reference], ["Organisation", a.organisation]],
      cta: { label: "Go to my employer account", href: a.accountUrl }, footnote: HELP, reason: REASON.application,
    });
  }
  return message(a.to, `An update on your employer registration (${a.reference})`, {
    unit: "Recruitment Academy", preheader: "We could not verify your details.", status: { tone: "neutral", label: "Not verified" },
    heading: `Thank you, ${first(a.name)}.`,
    paragraphs: [`We were not able to verify ${a.organisation} from the details we received. Reply to this email if you would like to send more information.`],
    facts: [["Reference", a.reference]], reason: REASON.application,
  });
}
