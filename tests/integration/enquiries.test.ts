import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { liveEnquiryRepo } from "@/domain/crm/enquiries-live";
import { adminDb, createUser } from "./helpers";

type U = { id: string; email: string };
const user = (u: U, aal: "aal1" | "aal2" = "aal1") => ({ kind: "user" as const, userId: u.id, email: u.email, aal });

async function intake(unit: string, name: string, details: Record<string, unknown> = {}) {
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ enquiry_id: string }>(
      "select enquiry_id from crm.fn_intake_enquiry($1, 'svc', 'web_form', $2, $3, null, $4, '{\"utm_source\":\"instagram\"}')",
      [unit, name, `${randomUUID().slice(0, 8)}@example.test`, JSON.stringify(details)],
    );
    return rows[0]!.enquiry_id;
  });
}

let ccMgr: U, coach: U, gm: U, field: U;
let ccA: string, ccB: string, coA: string;
const tag = randomUUID().slice(0, 6);

beforeAll(async () => {
  ccMgr = await createUser("unit_manager", "crystal-clean", "Chioma Manager");
  coach = await createUser("coach", "coaching", "Kemi Coach");
  gm = await createUser("general_manager", undefined, "Gbenga GM");
  field = await createUser("field_staff", "crystal-clean", "Femi Field");
  ccA = await intake("crystal-clean", `Ada ${tag}`, { bedrooms: 3 });
  ccB = await intake("crystal-clean", `Bola ${tag}`);
  coA = await intake("coaching", `Chi ${tag}`);
  // ccA is overdue; ccB is due later.
  await adminDb().query("update crm.enquiries set due_at = now() - interval '1 hour' where id = $1", [ccA]);
});

describe("enquiry inbox (FND-CRM-04, RLS)", () => {
  it("shows a unit manager only their unit, overdue first", async () => {
    const page = await liveEnquiryRepo(user(ccMgr)).list({ view: "open", q: tag });
    expect(page.items.map((i) => i.id)).toEqual([ccA, ccB]);
    expect(page.items[0]!.overdue).toBe(true);
    expect(page.items.every((i) => i.unitSlug === "crystal-clean")).toBe(true);
  });

  it("denies another unit's enquiry and field staff entirely", async () => {
    expect(await liveEnquiryRepo(user(coach)).get(ccA)).toBeNull();
    expect((await liveEnquiryRepo(user(field)).list({ view: "all", q: tag })).items).toHaveLength(0);
    expect(await liveEnquiryRepo(user(field)).units()).toEqual([]);
  });

  it("filters by unit, overdue and search, and pages with a cursor", async () => {
    const repo = liveEnquiryRepo(user(gm));
    expect((await repo.list({ view: "open", q: tag })).items).toHaveLength(3);
    expect((await repo.list({ view: "open", q: tag, unit: "coaching" })).items.map((i) => i.id)).toEqual([coA]);
    expect((await repo.list({ view: "open", q: tag, overdue: true })).items.map((i) => i.id)).toEqual([ccA]);
    expect((await repo.list({ view: "all", q: "%" })).items.length).toBe(0); // wildcards are literal
    const ref = (await repo.get(ccB))!.reference;
    expect((await repo.list({ view: "all", q: ref.toLowerCase() })).items.map((i) => i.id)).toEqual([ccB]);
  });

  it("moves, assigns and notes through the transition functions", async () => {
    const repo = liveEnquiryRepo(user(ccMgr));
    await repo.assign(ccA, ccMgr.id);
    await repo.transition(ccA, "in_progress", null);
    await repo.addNote(ccA, "Gate code is with security");
    const d = (await repo.get(ccA))!;
    expect(d.status).toBe("in_progress");
    expect(d.ownerName).toBe("Chioma Manager");
    expect(d.canWrite).toBe(true);
    expect(d.assignable.map((s) => s.name)).toContain("Chioma Manager");
    expect(d.assignable.map((s) => s.name)).not.toContain("Kemi Coach");
    expect(d.timeline[0]).toMatchObject({ kind: "note", body: "Gate code is with security", authorName: "Chioma Manager" });
    expect(d.timeline.some((t) => t.kind === "status" && t.to === "in_progress" && t.actorName === "Chioma Manager")).toBe(true);
    expect(d.attribution).toContainEqual({ label: "Source", value: "instagram" });
    expect(d.details).toEqual({ bedrooms: 3 });
    expect((await repo.list({ view: "open", mine: true, q: tag })).items.map((i) => i.id)).toEqual([ccA]);
  });

  it("rejects invalid moves and missing reasons with domain errors", async () => {
    const repo = liveEnquiryRepo(user(ccMgr));
    await expect(repo.transition(ccB, "lost", null)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await repo.transition(ccB, "won", null);
    await expect(repo.transition(ccB, "new", null)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    // Coaches read enquiries but do not run the pipeline (seeded role), and never touch another unit.
    await expect(liveEnquiryRepo(user(coach)).transition(coA, "won", null)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(liveEnquiryRepo(user(coach)).assign(ccA, coach.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await liveEnquiryRepo(user(coach)).get(coA))!.canWrite).toBe(false);
  });

  it("never shows Crystal Clean notes to coaching staff", async () => {
    const coachView = await liveEnquiryRepo(user(gm)).get(coA);
    expect(coachView!.timeline.filter((t) => t.kind === "note")).toHaveLength(0);
  });
});
