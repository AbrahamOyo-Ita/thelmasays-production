import type { Status } from "@/components/ui/labels";

/** Customer words for internal states. Never shows staff-only wording. */
export const ENQUIRY_STATUS: Record<string, { tone: Status; label: string; step: number }> = {
  new: { tone: "info", label: "Received", step: 0 },
  in_progress: { tone: "warning", label: "Being reviewed", step: 1 },
  quoted: { tone: "info", label: "Quote sent", step: 2 },
  won: { tone: "success", label: "Confirmed", step: 3 },
  lost: { tone: "neutral", label: "Closed", step: -1 },
};
export const ENQUIRY_STEPS = ["Received", "Being reviewed", "Quote sent", "Confirmed"] as const;

export const REGISTRATION_STATUS: Record<string, { tone: Status; label: string; next: string }> = {
  held: { tone: "warning", label: "Seat held", next: "Pay to keep your seat before the hold ends." },
  awaiting_review: { tone: "info", label: "Checking your payment", next: "We are confirming your transfer. You will get an update here." },
  confirmed: { tone: "success", label: "Registered", next: "You are in. We will send joining details before the start date." },
  waitlisted: { tone: "neutral", label: "On the waitlist", next: "If a seat opens, we offer it to you here and by email." },
  offered: { tone: "warning", label: "Seat offered", next: "A seat opened for you. Pay within 24 hours to keep it." },
  expired: { tone: "neutral", label: "Hold ended", next: "The hold ended before payment. Register again if seats are left." },
};

export const PAYMENT_STATUS: Record<string, { tone: Status; label: string }> = {
  unpaid: { tone: "warning", label: "To pay" },
  pending: { tone: "info", label: "Payment pending" },
  partially_paid: { tone: "warning", label: "Part paid" },
  paid: { tone: "success", label: "Paid" },
  overpaid: { tone: "info", label: "Paid" },
  refund_pending: { tone: "info", label: "Refund in progress" },
  partially_refunded: { tone: "neutral", label: "Part refunded" },
  refunded: { tone: "neutral", label: "Refunded" },
  disputed: { tone: "danger", label: "Under review" },
  reversed: { tone: "danger", label: "Reversed" },
};

export const SERVICE_LABEL: Record<string, string> = {
  office: "Office clean",
  home: "Home clean",
  deep: "Deep clean",
  post_construction: "Post-construction clean",
  one_to_one: "One-to-one coaching",
};
export const serviceLabel = (key: string) => SERVICE_LABEL[key] ?? key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const APPLICATION_STATUS: Record<string, { tone: Status; label: string; next: string }> = {
  submitted: { tone: "info", label: "Received", next: "A person reads every application. You hear from us by email." },
  under_review: { tone: "warning", label: "Being reviewed", next: "We are reading your application now." },
  accepted: { tone: "success", label: "Accepted", next: "Welcome. We will send joining details before the start." },
  waitlisted: { tone: "neutral", label: "On the waitlist", next: "All places are taken for now. We email you if one opens." },
  declined: { tone: "neutral", label: "Not this time", next: "Thank you for applying. Future cohorts are listed on the HerHaven page." },
  withdrawn: { tone: "neutral", label: "Withdrawn", next: "You withdrew this application." },
};
