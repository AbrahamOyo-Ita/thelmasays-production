import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENQUIRY_TRANSITIONS, needsReason, slaLabel, type EnquiryStatus } from "@/domain/crm/enquiry-status";

describe("enquiry state machine", () => {
  it("matches crm.enquiry_transitions in the migration", () => {
    const sql = readFileSync("supabase/migrations/20261218000500_crm.sql", "utf8");
    const block = sql.slice(sql.indexOf("insert into crm.enquiry_transitions values"), sql.indexOf("create or replace function crm.fn_enquiry_transition"));
    const fromSql = [...block.matchAll(/\('(\w+)', '(\w+)'\)/g)].map((m) => `${m[1]}>${m[2]}`).sort();
    const fromTs = Object.entries(ENQUIRY_TRANSITIONS)
      .flatMap(([from, tos]) => tos.map((to) => `${from}>${to}`))
      .sort();
    expect(fromTs).toEqual(fromSql);
  });

  it("asks for a reason when closing as lost or spam, and when reopening", () => {
    expect(needsReason("new", "lost")).toBe(true);
    expect(needsReason("new", "spam")).toBe(true);
    expect(needsReason("lost", "in_progress")).toBe(true);
    expect(needsReason("new", "in_progress")).toBe(false);
  });
});

describe("slaLabel", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const at = (mins: number) => new Date(now.getTime() + mins * 60_000);
  const open = (dueMins: number, status: EnquiryStatus = "new") => ({ status, dueAt: at(dueMins), firstResponseAt: null });

  it("flags overdue enquiries in danger", () => expect(slaLabel(open(-130), now)).toEqual({ text: "Overdue by 2 h 10 min", tone: "danger" }));
  it("warns in the last 30 minutes", () => expect(slaLabel(open(25), now)).toEqual({ text: "Due in 25 min", tone: "warning" }));
  it("is calm when there is time", () => expect(slaLabel(open(90), now)).toEqual({ text: "Due in 1 h 30 min", tone: "neutral" }));
  it("says replied once someone responded", () =>
    expect(slaLabel({ status: "in_progress", dueAt: at(-10), firstResponseAt: at(-20) }, now)?.text).toBe("Replied"));
  it("shows nothing for closed enquiries without a reply", () => expect(slaLabel(open(-10, "spam"), now)).toBeNull());
});
