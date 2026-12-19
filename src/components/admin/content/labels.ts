import type { Status } from "@/components/ui/labels";
import type { ArticleStatus } from "@/domain/cms/topics";

export const ARTICLE_STATUS: Record<ArticleStatus, { tone: Status; label: string }> = {
  draft: { tone: "neutral", label: "Draft" },
  in_review: { tone: "warning", label: "In review" },
  scheduled: { tone: "info", label: "Scheduled" },
  published: { tone: "success", label: "Published" },
  archived: { tone: "neutral", label: "Archived" },
};
