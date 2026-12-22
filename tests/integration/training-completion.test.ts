import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { claimAndLoadPortal } from "@/domain/crm/portal";
import { listCustomerInbox } from "@/domain/ntf/inbox";
import { runNotificationWorker } from "@/domain/ntf/worker";
import { registerForCohort, saveCohort, saveProgramme, transitionCohort, transitionProgramme } from "@/domain/ops/training";
import {
  approveCompletion, getAttendanceSheet, getCompletion, recordAttendance, revokeCertificate, saveSession, setCompletionRule, verifyCertificate,
} from "@/domain/ops/training-completion";
import type { UserActor } from "@/lib/auth/actor";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }): UserActor => ({ ...(userActor(u, "aal1") as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const lagos = (msFromNow: number) => new Date(Date.now() + msFromNow + 3_600_000).toISOString().slice(0, 16) + ":00+01:00";

async function drain() {
  for (let i = 0; i < 20; i++) {
    const r = await runNotificationWorker({ sendPush: vi.fn(async () => ({ kind: "accepted" as const })), alert: vi.fn(async () => {}) }, { eventLimit: 500, pushLimit: 500 });
    if (r.routed === 0 && r.failedEvents === 0) return;
  }
}

describe("training completion (TRN-004..006)", () => {
  it("attendance on a phone, rule check, staff approval, certificate, public verify, customer alert, revoke", async () => {
    const mgr = actorOf(await createUser("unit_manager", "training", "Manager"));
    const trainer = actorOf(await createUser("trainer", "training", "Trainer"));
    const unit = (await adminDb().query<{ id: string }>("select id from core.business_units where slug = 'training'")).rows[0]!.id;
    const programmeId = await saveProgramme(mgr, { id: null, unitId: unit, slug: `c-${randomUUID().slice(0, 8)}`, title: "Customer Care", summary: "" });
    await transitionProgramme(mgr, programmeId, "published");
    const cohortId = await saveCohort(mgr, { id: null, programmeId, name: "April", startsOn: day(1), endsOn: day(20), schedule: "", location: "Calabar", capacity: 5, feeKobo: 0n, closesAt: null });
    await transitionCohort(mgr, cohortId, "open");

    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const deps = { sendEmail: async () => {}, origin: "https://x.test" };
    const ada = await registerForCohort({ cohortId, fullName: "Ada Care", email, phone: null, idempotencyKey: randomUUID() }, deps);
    const bo = await registerForCohort({ cohortId, fullName: "Bo Late", email: `${randomUUID().slice(0, 8)}@example.test`, phone: null, idempotencyKey: randomUUID() }, deps);
    expect(ada.status).toBe("confirmed");
    await adminDb().query("update ops.cohorts set starts_on = current_date - 7 where id = $1", [cohortId]);
    await transitionCohort(mgr, cohortId, "running");
    await setCompletionRule(mgr, programmeId, 50, false);

    // A customer account with the same email, so the certificate alert has someone to reach.
    const { rows } = await adminDb().query<{ id: string }>("insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id", [email]);
    const customer: UserActor = { kind: "user", userId: rows[0]!.id, email, aal: "aal1", authenticatedAt: Date.now() };
    await claimAndLoadPortal(customer);

    const s1 = await saveSession(mgr, { id: null, cohortId, title: "Week 1", startsAt: lagos(-6 * 86_400_000) });
    const s2 = await saveSession(mgr, { id: null, cohortId, title: "Week 2", startsAt: lagos(-30 * 60_000) });
    const sheet = await getAttendanceSheet(trainer, s1);
    expect(sheet?.people.map((p) => p.name)).toEqual(["Ada Care", "Bo Late"]);
    const [regA, regB] = [sheet!.people.find((p) => p.name === "Ada Care")!.registrationId, sheet!.people.find((p) => p.name === "Bo Late")!.registrationId];
    await recordAttendance(trainer, s1, [{ registrationId: regA, mark: "present" }, { registrationId: regB, mark: "absent" }]);
    await recordAttendance(trainer, s2, [{ registrationId: regA, mark: "late" }, { registrationId: regB, mark: "absent" }]);

    const done = await getCompletion(mgr, cohortId);
    expect(done?.roster.find((r) => r.registrationId === regA)).toMatchObject({ pct: 100, eligible: true });
    expect(done?.roster.find((r) => r.registrationId === regB)).toMatchObject({ pct: 0, eligible: false, reason: "Attendance is 0%; the rule needs 50%." });
    await expect(approveCompletion(trainer, regA, null)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(approveCompletion(mgr, regB, null)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });

    const number = await approveCompletion(mgr, regA, null);
    expect(number).toMatch(/^TC-[2-9A-Z]{5}-[2-9A-Z]{5}$/);
    expect(await verifyCertificate(number.toLowerCase())).toMatchObject({ holderName: "Ada Care", programme: "Customer Care", cohort: "April", status: "valid" });
    expect(await verifyCertificate("TC-22222-22222")).toBeNull();

    await drain();
    expect((await listCustomerInbox(customer)).items.map((n) => n.title)).toContain("Your certificate is ready. Training.");
    expect((await claimAndLoadPortal(customer)).registrations.find((r) => r.reference === ada.reference)?.certificate).toBe(number);

    const certId = (await getCompletion(mgr, cohortId))!.roster.find((r) => r.registrationId === regA)!.certificateId!;
    await revokeCertificate(mgr, certId, "Issued in error, attendance was misrecorded");
    expect((await verifyCertificate(number))?.status).toBe("revoked");
    expect((await claimAndLoadPortal(customer)).registrations.find((r) => r.reference === ada.reference)?.certificate).toBeNull();
    void bo;
  });
});
