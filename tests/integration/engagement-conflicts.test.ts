import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { adminDb, createUser, userActor } from "./helpers";
import { submitEngagementRequest } from "@/app/(public)/work-with-thelma/actions";
import { getGuestEnquiryStatus } from "@/domain/crm/guest-status";

const details = (start: string, end: string) => ({ organiser: "Event organiser", organisation: "Example Ltd",
  eventName: "Example event", eventType: "Conference", startsAt: start, endsAt: end,
  venue: "Example Hall", city: "Calabar", audienceSize: 120, budgetRange: "To discuss",
  recordingPermission: false, travelRequired: false });

async function request(unit: "compere" | "speaking", start: string, end: string) {
  return withTx({ kind: "service" }, async (tx) => {
    const key = randomUUID();
    const info = { ...details(start, end), ...(unit === "speaking" ? { topic: "Leadership", audienceProfile: "Professionals" } : {}) };
    const intake = await tx.query<{ enquiry_id: string; reference: string }>(
      "select enquiry_id,reference from crm.fn_intake_enquiry($1,'event','web_form','Event organiser',$2,null,$3::jsonb,'{}',$4)",
      [unit, `${key}@example.test`, JSON.stringify(info), key],
    );
    await tx.query("select ops.fn_record_engagement_request($1,$2::jsonb)", [intake.rows[0]!.enquiry_id, JSON.stringify(info)]);
    return intake.rows[0]!;
  });
}

async function reserve(kind: "compere" | "speaking", start: string, end: string, confirm: boolean) {
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      "select ops.fn_hold_reservation((select id from ops.resources where key='thelma'),(select id from core.business_units where slug=$1),$1::ops.reservation_kind,$2,$3,0,0,4320,$4) id",
      [kind, start, end, randomUUID()],
    );
    if (confirm) await tx.query("select ops.fn_reservation_transition($1,'confirmed','Booked')", [rows[0]!.id]);
  });
}

describe("engagement status link (D-072)", () => {
  it("opens the organiser's own request, and a replay gets a fresh working link while the request is stored once", async () => {
    const key = randomUUID();
    const input = { ...details("2027-03-05T10:00:00+01:00", "2027-03-05T11:00:00+01:00"), unit: "compere" as const,
      name: "Public organiser", email: `${key}@example.test`, idempotencyKey: key };
    const first = await submitEngagementRequest(input);
    const again = await submitEngagementRequest(input);
    if (!first.ok || !again.ok) throw new Error("request failed");
    expect(again.reference).toBe(first.reference);
    const token = (path: string) => new URL(path, "https://x.invalid").searchParams.get("t") ?? undefined;
    expect(await getGuestEnquiryStatus(first.reference, token(first.statusPath!))).not.toBeNull();
    expect(await getGuestEnquiryStatus(again.reference, token(again.statusPath!))).not.toBeNull();
    expect(await getGuestEnquiryStatus(first.reference, "wrong-token")).toBeNull();
    const db = await adminDb();
    const n = await db.query("select count(*)::int as n from crm.enquiries where reference = $1", [first.reference]);
    expect(n.rows[0].n).toBe(1);
  });
});

describe("engagement calendar labels", () => {
  it("submits the public request without returning staff conflict data", async () => {
    const key = randomUUID();
    const response = await submitEngagementRequest({ ...details("2027-02-20T10:00:00+01:00", "2027-02-20T11:00:00+01:00"),
      unit: "compere", name: "Public organiser", email: `${key}@example.test`, idempotencyKey: key });
    expect(response.ok).toBe(true);
    // D-072: the only addition is the customer's own private status link, never staff conflict data.
    expect(Object.keys(response).sort()).toEqual(["demo", "ok", "reference", "statusPath"]);
    if (response.ok) expect(response.statusPath).toMatch(new RegExp(`^/r/${response.reference}\\?t=[A-Za-z0-9_-]+$`));
    if (response.ok) expect(response.reference).toMatch(/^EN-/);
  });

  it("labels a confirmed overlap Conflict for staff and keeps the client reference generic", async () => {
    await reserve("speaking", "2027-02-17 10:00+01", "2027-02-17 11:00+01", true);
    const sent = await request("compere", "2027-02-17 10:00+01", "2027-02-17 11:00+01");
    expect(Object.keys(sent).sort()).toEqual(["enquiry_id", "reference"]);
    const label = await adminDb().query<{ calendar_label: string }>(
      "select calendar_label::text from ops.engagement_requests where enquiry_id=$1", [sent.enquiry_id],
    );
    expect(label.rows[0]!.calendar_label).toBe("conflict");
  });

  it("distinguishes tentative conflict from an available request", async () => {
    await reserve("compere", "2027-02-18 10:00+01", "2027-02-18 11:00+01", false);
    const tentative = await request("speaking", "2027-02-18 10:00+01", "2027-02-18 11:00+01");
    const available = await request("speaking", "2027-02-18 14:00+01", "2027-02-18 15:00+01");
    const result = await adminDb().query<{ enquiry_id: string; calendar_label: string }>(
      "select enquiry_id,calendar_label::text from ops.engagement_requests where enquiry_id=any($1::uuid[]) order by enquiry_id",
      [[tentative.enquiry_id, available.enquiry_id]],
    );
    expect(result.rows.find((r) => r.enquiry_id === tentative.enquiry_id)?.calendar_label).toBe("tentative_conflict");
    expect(result.rows.find((r) => r.enquiry_id === available.enquiry_id)?.calendar_label).toBe("available");
  });

  it("denies another unit and anonymous users the staff-only label", async () => {
    const sent = await request("compere", "2027-02-19 10:00+01", "2027-02-19 11:00+01");
    const coach = await createUser("unit_manager", "coaching");
    const other = await withTx(userActor(coach, "aal2"), (tx) =>
      tx.query("select calendar_label from ops.engagement_requests where enquiry_id=$1", [sent.enquiry_id]));
    expect(other.rows).toHaveLength(0);
    await expect(withTx({ kind: "anon" }, (tx) =>
      tx.query("select calendar_label from ops.engagement_requests where enquiry_id=$1", [sent.enquiry_id])))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("places an idempotent 72-hour tentative hold with travel buffers", async () => {
    const sent = await request("compere", "2027-02-25 10:00+01", "2027-02-25 11:00+01");
    const key = randomUUID();
    const hold = async () => withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>("select ops.fn_hold_engagement($1,60,30,$2) id", [sent.enquiry_id, key]);
      return rows[0]!.id;
    });
    const id = await hold();
    expect(await hold()).toBe(id);
    const { rows } = await adminDb().query<{ status: string; buffer_before: number; buffer_after: number; hours: string }>(
      `select status::text,buffer_before_minutes as buffer_before,buffer_after_minutes as buffer_after,
        round(extract(epoch from (expires_at-created_at))/3600)::text hours
       from ops.resource_reservations where id=$1`, [id],
    );
    expect(rows[0]).toMatchObject({ status: "held", buffer_before: 60, buffer_after: 30, hours: "72" });
  });
});
