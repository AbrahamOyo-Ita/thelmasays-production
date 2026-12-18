import "server-only";
import { DomainError } from "@/lib/db/errors";
import { canTransition, ENQUIRY_STATUSES, needsReason, OPEN_STATUSES, ENQUIRY_STATUS_LABEL, type EnquiryStatus } from "./enquiry-status";
import {
  decodeCursor,
  encodeCursor,
  PAGE_SIZE,
  type EnquiryDetail,
  type EnquiryPage,
  type EnquiryRepo,
  type EnquiryRow,
  type TimelineItem,
} from "./enquiry-types";

/**
 * Sprint 0 / staging data while no database is connected (D-008). Fictional people and requests, shown with
 * the "Demo content" label. Changes live in memory on one server instance and reset on redeploy.
 */
const VIEWER = "00000000-0000-4000-8000-00000000d001";
const STAFF: Record<string, { id: string; name: string; units: string[] | "all" }> = {
  owner: { id: VIEWER, name: "Thelma (you)", units: "all" },
  cc: { id: "00000000-0000-4000-8000-00000000d002", name: "Demo manager, Crystal Clean", units: ["crystal-clean"] },
  co: { id: "00000000-0000-4000-8000-00000000d003", name: "Demo coach", units: ["coaching"] },
  ev: { id: "00000000-0000-4000-8000-00000000d004", name: "Demo events lead", units: ["speaking", "compere", "productions"] },
};
const UNITS: Record<string, { id: string; name: string }> = {
  "crystal-clean": { id: "00000000-0000-4000-8000-00000000a001", name: "Crystal Clean" },
  coaching: { id: "00000000-0000-4000-8000-00000000a002", name: "Coaching" },
  speaking: { id: "00000000-0000-4000-8000-00000000a003", name: "Speaking" },
  compere: { id: "00000000-0000-4000-8000-00000000a004", name: "Compere" },
  productions: { id: "00000000-0000-4000-8000-00000000a005", name: "Productions" },
};

type DemoEnquiry = Omit<EnquiryDetail, "unitName" | "ownerName" | "overdue" | "canWrite" | "canNote" | "assignable" | "unitId">;

const MIN = 60_000;

function seed(now: number): DemoEnquiry[] {
  let n = 0;
  const make = (
    unit: string,
    ref: string,
    customer: string,
    service: string,
    source: string,
    status: EnquiryStatus,
    createdMinsAgo: number,
    slaMins: number,
    details: Record<string, unknown>,
    extra: Partial<DemoEnquiry> = {},
  ): DemoEnquiry => {
    n++;
    const id = `00000000-0000-4000-8000-0000000e${String(n).padStart(4, "0")}`;
    const createdAt = new Date(now - createdMinsAgo * MIN);
    return {
      id,
      reference: ref,
      unitSlug: unit,
      serviceKey: service,
      source,
      status,
      ownerId: null,
      dueAt: new Date(createdAt.getTime() + slaMins * MIN),
      firstResponseAt: status === "new" ? null : new Date(createdAt.getTime() + 40 * MIN),
      createdAt,
      customerName: customer,
      customer: { id: `${id.slice(0, -4)}c${String(n).padStart(3, "0")}`, fullName: customer, email: `demo${n}@example.com`, phone: `+23480000000${String(n).padStart(2, "0")}`, emailVerified: false, phoneVerified: false },
      details,
      attribution: source === "web_form" ? [{ label: "Source", value: "instagram" }, { label: "First touch", value: "social" }] : [],
      lostReason: null,
      timeline: [{ kind: "status", id: `${id}-h0`, at: createdAt, from: null, to: "new", reason: null, actorName: null }],
      ...extra,
    };
  };
  return [
    make("crystal-clean", "CC-7K3Q9", "Demo customer: Adaeze", "deep", "web_form", "new", 150, 120, { property: "Duplex or house", bedrooms: 4, area: "Lekki Phase 1", window: "Morning", date: "Sat 20 Dec" }),
    make("crystal-clean", "CC-M4R8T", "Demo customer: Tunde", "post_construction", "web_form", "new", 95, 120, { property: "Office", area: "Victoria Island", notes_from_form: "Builders finish on Friday" }),
    make("crystal-clean", "CC-9HV2X", "Demo customer: Ngozi", "residential", "whatsapp", "in_progress", 300, 120, { property: "Apartment or flat", bedrooms: 2, area: "Yaba" }, { ownerId: STAFF.cc!.id }),
    make("coaching", "CO-3PZ7K", "Demo customer: Bisi", "one_to_one", "web_form", "new", 20, 240, { goal: "Grow my business", format: "Online" }),
    make("coaching", "CO-T6W2N", "Demo customer: Ife", "group", "referral", "quoted", 2_000, 240, { goal: "Leadership", format: "In person" }, { ownerId: STAFF.co!.id }),
    make("speaking", "EN-8QX4M", "Demo customer: Demo Bank Ltd", "keynote", "email", "in_progress", 900, 240, { event: "Women in finance forum", date: "Feb 2027", audience: 300 }, { ownerId: VIEWER }),
    make("compere", "EN-2KD9R", "Demo customer: Kunle and Ada", "wedding", "web_form", "new", 230, 240, { event: "Wedding reception", date: "14 Mar 2027", guests: 450 }),
    make("productions", "PR-5NJ7V", "Demo customer: Demo Foods", "brand_film", "web_form", "won", 7_000, 480, { deliverable: "60 second brand film" }, { ownerId: STAFF.ev!.id }),
    make("crystal-clean", "CC-W3B6Q", "Demo customer: Emeka", "office", "phone", "lost", 5_000, 120, { area: "Ikeja" }, { lostReason: "Chose a cheaper provider" }),
    make("coaching", "CO-Y7M2D", "Demo sender", "one_to_one", "web_form", "spam", 3_000, 240, {}),
  ];
}

let store: DemoEnquiry[] | undefined;
const db = () => (store ??= seed(Date.now()));

function unitAllowed(staff: (typeof STAFF)[string], unit: string) {
  return staff.units === "all" || staff.units.includes(unit);
}

function decorate(e: DemoEnquiry, now: number): EnquiryRow {
  return {
    ...e,
    unitName: UNITS[e.unitSlug]?.name ?? e.unitSlug,
    ownerName: e.ownerId ? (Object.values(STAFF).find((s) => s.id === e.ownerId)?.name ?? "Team member") : null,
    overdue: OPEN_STATUSES.includes(e.status) && e.dueAt.getTime() < now && !e.firstResponseAt,
  };
}

function find(id: string): DemoEnquiry {
  const e = db().find((x) => x.id === id);
  if (!e) throw new DomainError("NOT_FOUND", "Enquiry not found.");
  return e;
}

export const demoEnquiryRepo: EnquiryRepo = {
  mode: "demo",
  viewerId: VIEWER,

  async units() {
    return Object.entries(UNITS).map(([slug, u]) => ({ slug, name: u.name }));
  },

  async list(f) {
    const now = Date.now();
    const q = f.q?.trim().toLowerCase();
    const scoped = db()
      .map((e) => decorate(e, now))
      .filter((e) => (!f.unit || e.unitSlug === f.unit) && (!f.mine || e.ownerId === VIEWER));
    const openOrder = f.view === "open" || (f.view !== "all" && OPEN_STATUSES.includes(f.view));
    let rows = scoped.filter(
      (e) =>
        (f.view === "all" || (f.view === "open" ? OPEN_STATUSES.includes(e.status) : e.status === f.view)) &&
        (!f.overdue || e.overdue) &&
        (!q || e.reference.toLowerCase().startsWith(q) || e.customerName.toLowerCase().includes(q)),
    );
    rows.sort(
      (a, b) =>
        (openOrder
          ? Number(Boolean(a.firstResponseAt)) - Number(Boolean(b.firstResponseAt)) || a.dueAt.getTime() - b.dueAt.getTime()
          : b.createdAt.getTime() - a.createdAt.getTime()) || a.id.localeCompare(b.id),
    );
    const cursor = decodeCursor(f.cursor);
    if (cursor) {
      const i = rows.findIndex((r) => r.id === cursor.id);
      rows = i >= 0 ? rows.slice(i + 1) : rows;
    }
    const page = rows.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    const counts = Object.fromEntries(ENQUIRY_STATUSES.map((s) => [s, scoped.filter((e) => e.status === s).length])) as EnquiryPage["counts"];
    counts.open = scoped.filter((e) => OPEN_STATUSES.includes(e.status)).length;
    counts.all = scoped.length;
    counts.overdue = scoped.filter((e) => e.overdue).length;
    return { items: page, nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor(openOrder ? last.dueAt : last.createdAt, last.id, Boolean(last.firstResponseAt)) : null, counts };
  },

  async get(id) {
    const e = db().find((x) => x.id === id);
    if (!e) return null;
    return {
      ...e,
      ...decorate(e, Date.now()),
      unitId: UNITS[e.unitSlug]?.id ?? "",
      canWrite: true,
      canNote: true,
      assignable: Object.values(STAFF)
        .filter((s) => unitAllowed(s, e.unitSlug))
        .map((s) => ({ id: s.id, name: s.name })),
      timeline: [...e.timeline].sort((a, b) => b.at.getTime() - a.at.getTime()),
    };
  },

  async transition(id, to, reason) {
    const e = find(id);
    if (!canTransition(e.status, to)) {
      throw new DomainError("INVALID_TRANSITION", `An enquiry cannot move from ${ENQUIRY_STATUS_LABEL[e.status]} to ${ENQUIRY_STATUS_LABEL[to]}.`);
    }
    const why = reason?.trim() || null;
    if (needsReason(e.status, to) && !why) throw new DomainError("VALIDATION_FAILED", "Add a reason.");
    const item: TimelineItem = { kind: "status", id: `${id}-h${e.timeline.length}`, at: new Date(), from: e.status, to, reason: why, actorName: STAFF.owner!.name };
    e.timeline.push(item);
    if (to === "lost") e.lostReason = why;
    if (to === "in_progress") e.lostReason = null;
    if (to !== "spam") e.firstResponseAt ??= new Date();
    e.status = to;
  },

  async assign(id, ownerId) {
    const e = find(id);
    if (ownerId && !Object.values(STAFF).some((s) => s.id === ownerId && unitAllowed(s, e.unitSlug))) {
      throw new DomainError("VALIDATION_FAILED", "That person does not work in this business.");
    }
    e.ownerId = ownerId;
  },

  async addNote(id, body) {
    const e = find(id);
    e.timeline.push({ kind: "note", id: `${id}-n${e.timeline.length}`, at: new Date(), body, authorName: STAFF.owner!.name });
  },
};
