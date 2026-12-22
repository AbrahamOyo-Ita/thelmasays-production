import type { Status } from "@/components/ui/labels";

export const APPLICATION_STATUS: Record<string, { tone: Status; label: string }> = {
  submitted: { tone: "info", label: "New" },
  under_review: { tone: "warning", label: "Under review" },
  accepted: { tone: "success", label: "Accepted" },
  waitlisted: { tone: "neutral", label: "Waitlisted" },
  declined: { tone: "neutral", label: "Declined" },
  withdrawn: { tone: "neutral", label: "Withdrawn" },
};

/** HHV-004: approval and payment are separate, so an accepted paid place says what it is waiting for. */
export function acceptedLabel(status: string, paid: boolean | null): { tone: Status; label: string } {
  if (status !== "accepted" || paid === null) return APPLICATION_STATUS[status] ?? APPLICATION_STATUS.submitted!;
  return paid ? { tone: "success", label: "Accepted, paid" } : { tone: "warning", label: "Accepted, awaiting payment" };
}
