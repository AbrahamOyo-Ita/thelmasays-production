/** Shared with client components: no server imports here. */
export const TOPICS = ["business", "events", "hiring", "leadership", "community", "careers"] as const;
export type Topic = (typeof TOPICS)[number];
export const TOPIC_LABEL: Record<Topic, string> = {
  business: "Business", events: "Events", hiring: "Hiring", leadership: "Leadership", community: "Community", careers: "Careers",
};
export type ArticleStatus = "draft" | "in_review" | "scheduled" | "published" | "archived";
