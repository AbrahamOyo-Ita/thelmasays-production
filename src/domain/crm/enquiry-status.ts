/** FND-CRM-06. Mirrors crm.enquiry_transitions; tests/unit/enquiry-status.test.ts keeps them in step. Client safe. */
import type { Status } from "@/components/ui/labels";

export const ENQUIRY_STATUSES = ["new", "in_progress", "quoted", "won", "lost", "spam"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const OPEN_STATUSES: readonly EnquiryStatus[] = ["new", "in_progress", "quoted"];

export const ENQUIRY_TRANSITIONS: Record<EnquiryStatus, readonly EnquiryStatus[]> = {
  new: ["in_progress", "quoted", "won", "lost", "spam"],
  in_progress: ["quoted", "won", "lost", "spam"],
  quoted: ["in_progress", "won", "lost"],
  won: [],
  lost: ["in_progress"],
  spam: ["new"],
};

export const ENQUIRY_STATUS_LABEL: Record<EnquiryStatus, string> = {
  new: "New",
  in_progress: "In progress",
  quoted: "Quoted",
  won: "Won",
  lost: "Lost",
  spam: "Spam",
};

export const ENQUIRY_STATUS_TONE: Record<EnquiryStatus, Status> = {
  new: "info",
  in_progress: "warning",
  quoted: "info",
  won: "success",
  lost: "neutral",
  spam: "neutral",
};

/** Button text names the outcome. */
export const TRANSITION_ACTION_LABEL: Record<EnquiryStatus, string> = {
  new: "Not spam: move to New",
  in_progress: "Start working on it",
  quoted: "Mark as quoted",
  won: "Mark as won",
  lost: "Mark as lost",
  spam: "Mark as spam",
};

export function canTransition(from: EnquiryStatus, to: EnquiryStatus): boolean {
  return ENQUIRY_TRANSITIONS[from].includes(to);
}

/** Lost and spam need a reason, and so does reopening a lost or spam enquiry. Same rule as the SQL. */
export function needsReason(from: EnquiryStatus, to: EnquiryStatus): boolean {
  return to === "lost" || to === "spam" || from === "lost" || from === "spam";
}

export function isEnquiryStatus(v: unknown): v is EnquiryStatus {
  return typeof v === "string" && (ENQUIRY_STATUSES as readonly string[]).includes(v);
}

export const SOURCE_LABEL: Record<string, string> = {
  web_form: "Website",
  whatsapp: "WhatsApp",
  phone: "Phone",
  email: "Email",
  referral: "Referral",
  event: "Event",
  walk_in: "Walk-in",
  other: "Other",
};

function span(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60_000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"}`;
}

/** SLA wording for lists: "Overdue by 2 h", "Due in 45 min", "Replied". */
export function slaLabel(
  e: { status: EnquiryStatus; dueAt: Date; firstResponseAt: Date | null },
  now: Date,
): { text: string; tone: Status } | null {
  if (e.firstResponseAt || !OPEN_STATUSES.includes(e.status)) return e.firstResponseAt ? { text: "Replied", tone: "neutral" } : null;
  const diff = e.dueAt.getTime() - now.getTime();
  if (diff < 0) return { text: `Overdue by ${span(-diff)}`, tone: "danger" };
  return { text: `Due in ${span(diff)}`, tone: diff <= 30 * 60_000 ? "warning" : "neutral" };
}
