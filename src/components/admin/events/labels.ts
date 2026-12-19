import type { Status } from "@/components/ui/labels";

export const EVENT_STATUS: Record<string, { tone: Status; label: string }> = {
  draft: { tone: "neutral", label: "Draft" },
  published: { tone: "success", label: "On sale" },
  cancelled: { tone: "danger", label: "Cancelled" },
  completed: { tone: "neutral", label: "Completed" },
};

export const ORDER_STATUS: Record<string, { tone: Status; label: string }> = {
  reserved: { tone: "warning", label: "Held" },
  awaiting_review: { tone: "info", label: "Receipt to check" },
  confirmed: { tone: "success", label: "Confirmed" },
  expired: { tone: "neutral", label: "Hold ran out" },
  cancelled: { tone: "danger", label: "Cancelled" },
};

/** Lagos wall-clock time for a datetime-local input (UTC+1 all year). */
export const toLocalInput = (d: Date | null | undefined) => (d ? new Date(d.getTime() + 3_600_000).toISOString().slice(0, 16) : "");
