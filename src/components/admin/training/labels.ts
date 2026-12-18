import type { Status } from "@/components/ui/labels";

export const COHORT_STATUS: Record<string, { tone: Status; label: string }> = {
  draft: { tone: "neutral", label: "Draft" },
  open: { tone: "success", label: "Registration open" },
  closed: { tone: "warning", label: "Registration closed" },
  running: { tone: "info", label: "Running" },
  completed: { tone: "neutral", label: "Completed" },
  cancelled: { tone: "danger", label: "Cancelled" },
};
