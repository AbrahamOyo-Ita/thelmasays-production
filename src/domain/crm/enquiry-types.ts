import type { EnquiryStatus } from "./enquiry-status";

export type EnquiryView = "open" | "all" | EnquiryStatus;

export type EnquiryFilters = {
  view: EnquiryView;
  unit?: string;
  overdue?: boolean;
  mine?: boolean;
  q?: string;
  cursor?: string;
};

export type EnquiryRow = {
  id: string;
  reference: string;
  unitSlug: string;
  unitName: string;
  serviceKey: string;
  source: string;
  status: EnquiryStatus;
  ownerId: string | null;
  ownerName: string | null;
  dueAt: Date;
  firstResponseAt: Date | null;
  createdAt: Date;
  customerName: string;
  overdue: boolean;
};

export type EnquiryPage = {
  items: EnquiryRow[];
  nextCursor: string | null;
  counts: Record<EnquiryStatus, number> & { open: number; all: number; overdue: number };
};

export type TimelineItem =
  | { kind: "status"; id: string; at: Date; from: EnquiryStatus | null; to: EnquiryStatus; reason: string | null; actorName: string | null }
  | { kind: "note"; id: string; at: Date; body: string; authorName: string };

export type EnquiryDetail = EnquiryRow & {
  unitId: string;
  customer: { id: string; fullName: string; email: string | null; phone: string | null; emailVerified: boolean; phoneVerified: boolean } | null;
  details: Record<string, unknown>;
  attribution: { label: string; value: string }[];
  lostReason: string | null;
  timeline: TimelineItem[];
  canWrite: boolean;
  canNote: boolean;
  assignable: { id: string; name: string }[];
};

export interface EnquiryRepo {
  readonly mode: "live" | "demo";
  readonly viewerId: string;
  units(): Promise<{ slug: string; name: string }[]>;
  list(filters: EnquiryFilters): Promise<EnquiryPage>;
  get(id: string): Promise<EnquiryDetail | null>;
  transition(id: string, to: EnquiryStatus, reason: string | null): Promise<void>;
  assign(id: string, ownerId: string | null): Promise<void>;
  addNote(id: string, body: string): Promise<void>;
}

export const PAGE_SIZE = 25;

/** Keyset cursor. `replied` is part of the open-view sort: unanswered enquiries come first. */
export function encodeCursor(at: Date, id: string, replied = false): string {
  return Buffer.from(JSON.stringify([at.toISOString(), id, replied])).toString("base64url");
}

export function decodeCursor(cursor: string | undefined): { at: Date; id: string; replied: boolean } | null {
  if (!cursor) return null;
  try {
    const [at, id, replied] = JSON.parse(Buffer.from(cursor, "base64url").toString()) as [string, string, boolean?];
    const d = new Date(at);
    if (Number.isNaN(d.getTime()) || typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    return { at: d, id, replied: replied === true };
  } catch {
    return null;
  }
}

export function humanise(key: string): string {
  // snake_case, kebab-case and camelCase keys all read as words: "accessNotes" → "Access notes".
  const s = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
