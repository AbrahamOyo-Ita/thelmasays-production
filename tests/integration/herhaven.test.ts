import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { claimAndLoadPortal } from "@/domain/crm/portal";
import {
  applicationFileUrl, applyToCohort, decideApplication, getApplication, getHerHavenSetup, listApplications, listPublicHerHaven, matchMentor, saveMentor,
  setApplicationForm, sweepHerHaven, withdrawMyApplication,
} from "@/domain/ops/herhaven";
import { listPublicCohorts, saveCohort, saveProgramme, transitionCohort, transitionProgramme } from "@/domain/ops/training";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, count, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, ...new Array(64).fill(32)]);

describe("HerHaven applications (HHV-001..005)", () => {
  it("apply with a file, review, accept a paid place, bill separately, match a mentor, withdraw", async () => {
    const mgr = actorOf(await createUser("unit_manager", "herhaven", "HH Manager"));
    const setup0 = await getHerHavenSetup(mgr);
    expect(setup0.canManage).toBe(true);
    const programmeId = await saveProgramme(mgr, { id: null, unitId: setup0.unitId!, slug: `m-${randomUUID().slice(0, 8)}`, title: "Mentorship Circle", summary: "Six months.", kind: "mentorship" });
    await setApplicationForm(mgr, programmeId, [
      { id: "why", label: "Why do you want a mentor?", kind: "long_text", required: true, help: "", options: [] },
      { id: "track", label: "Track", kind: "choice", required: true, help: "", options: ["Career", "Business"] },
      { id: "cv", label: "CV", kind: "file", required: false, help: "PDF is best.", options: [] },
    ]);
    await transitionProgramme(mgr, programmeId, "published");
    const cohortId = await saveCohort(mgr, { id: null, programmeId, name: "Spring", startsOn: day(30), endsOn: day(200), schedule: "", location: "Calabar", capacity: 2, feeKobo: 2_500_000n, closesAt: null });
    await transitionCohort(mgr, cohortId, "open");

    const listed = (await listPublicHerHaven()).find((p) => p.cohortId === cohortId);
    expect(listed).toMatchObject({ kind: "mentorship", placesLeft: 2, feeKobo: "2500000" });
    expect(listed?.form.map((f) => f.kind)).toEqual(["long_text", "choice", "file"]);
    expect((await listPublicCohorts()).some((c) => c.cohortId === cohortId)).toBe(false);

    const sent: EmailMessage[] = [];
    const store = memoryStore();
    const deps = { sendEmail: async (m: EmailMessage) => void sent.push(m), origin: "https://x.test", store };
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const key = randomUUID();
    const input = { cohortId, fullName: "Ada Haven", email, phone: null, idempotencyKey: key, answers: [{ id: "why", value: "To grow." }, { id: "track", value: "Business" }], files: [{ id: "cv", bytes: pdf }] };
    const r = await applyToCohort(input, deps);
    expect(r.reference).toMatch(/^HH-/);
    expect((await applyToCohort(input, deps)).replay).toBe(true);
    expect(sent.filter((m) => m.subject.includes(r.reference))).toHaveLength(1);
    expect([...store.files.keys()].some((k) => /^applications\/[0-9a-f-]{36}\/cv\.pdf$/.test(k))).toBe(true);
    await expect(applyToCohort({ ...input, idempotencyKey: randomUUID(), files: [{ id: "cv", bytes: new Uint8Array([1, 2, 3]) }] }, deps)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });

    const row = (await listApplications(mgr, { cohort: cohortId }))[0]!;
    expect(row).toMatchObject({ reference: r.reference, name: "Ada Haven", status: "submitted" });
    const detail = await getApplication(mgr, row.id);
    expect(detail?.answers.map((a) => a.label)).toEqual(["Why do you want a mentor?", "Track", "CV"]);
    expect(detail?.next).toContain("accepted");
    expect(await applicationFileUrl(mgr, row.id, "cv", store)).toMatch(/^data:application\/pdf;base64,/);
    expect(await count("select count(*) from audit.log where action = 'application.file_viewed' and target_id = $1", [row.id])).toBe(1);

    // A manager of another business sees nothing.
    const other = actorOf(await createUser("unit_manager", "crystal-clean"));
    expect(await listApplications(other)).toEqual([]);
    expect(await getApplication(other, row.id)).toBeNull();

    await decideApplication(mgr, row.id, "accepted", "Strong fit", deps);
    const after = await getApplication(mgr, row.id);
    // Accepted, awaiting payment. The manager has no finance.read, so no amounts, only the state (HHV-004).
    expect(after).toMatchObject({ status: "accepted", billed: true, paid: false, invoice: null });
    const invoiceNumber = (await adminDb().query<{ number: string; amount_kobo: string }>(
      "select i.number, i.amount_kobo from ops.applications a join fin.invoices i on i.id = a.invoice_id where a.id = $1", [row.id])).rows[0]!;
    expect(invoiceNumber.amount_kobo).toBe("2500000");
    expect(sent.find((m) => m.subject.startsWith("You are accepted"))?.text).toMatch(/\/pay\/INV-\d{4}-\d{6}\?t=/);
    expect((await sweepHerHaven(deps)).billed).toBe(0);

    const mentorId = await saveMentor(mgr, { id: null, unitId: setup0.unitId!, name: "Mentor Ngozi", focus: "Retail", active: true });
    await matchMentor(mgr, row.id, mentorId, "Retail background, same city");
    expect((await getApplication(mgr, row.id))?.match).toMatchObject({ mentor: "Mentor Ngozi" });

    // The applicant signs up, sees the application, and withdraws; the unpaid invoice is voided.
    const { rows } = await adminDb().query<{ id: string }>("insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id", [email]);
    const ada: UserActor = { kind: "user", userId: rows[0]!.id, email, aal: "aal1", authenticatedAt: Date.now() };
    const portal = await claimAndLoadPortal(ada);
    expect(portal.applications.find((a) => a.reference === r.reference)).toMatchObject({ status: "accepted", paid: false });
    await withdrawMyApplication(ada, r.reference);
    expect((await adminDb().query("select status from fin.invoices where number = $1", [invoiceNumber.number])).rows[0]!.status).toBe("void");
    expect((await claimAndLoadPortal(ada)).invoices.some((i) => i.number === invoiceNumber.number)).toBe(false);
  });
});
