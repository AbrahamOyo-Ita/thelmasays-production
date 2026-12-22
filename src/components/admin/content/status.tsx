import { StatusBadge, StatusDot, type Status } from "@/components/ui/labels";
import { formatDate, formatTime } from "@/lib/time";
import type { EntrySummary } from "@/domain/cms/service";

/** One clear line about where a page stands. Status is always dot plus label. */
export function entryState(e: Pick<EntrySummary, "status" | "hasChanges" | "isLive" | "scheduledFor">): { status: Status; label: string } {
  switch (e.status) {
    case "in_review":
      return { status: "warning", label: "In review" };
    case "scheduled":
      return { status: "info", label: e.scheduledFor ? `Publishes ${formatDate(new Date(e.scheduledFor))}, ${formatTime(new Date(e.scheduledFor))}` : "Scheduled" };
    case "archived":
      return { status: "neutral", label: "Unpublished" };
    case "published":
      return { status: "success", label: "Live" };
    case "draft":
      return e.isLive ? { status: "info", label: "Live, with unpublished changes" } : e.hasChanges ? { status: "neutral", label: "Draft, not live yet" } : { status: "neutral", label: "Original version" };
  }
}

export function EntryStatus({ entry, className }: { entry: Pick<EntrySummary, "status" | "hasChanges" | "isLive" | "scheduledFor">; className?: string }) {
  const s = entryState(entry);
  return (
    <StatusBadge status={s.status} className={className}>
      {s.label}
    </StatusBadge>
  );
}

export function when(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${formatDate(d)}, ${formatTime(d)}`;
}

export function EntryStatusDot({ entry, className }: { entry: Pick<EntrySummary, "status" | "hasChanges" | "isLive" | "scheduledFor">; className?: string }) {
  const s = entryState(entry);
  return (
    <StatusDot status={s.status} className={className}>
      {s.label}
    </StatusDot>
  );
}
