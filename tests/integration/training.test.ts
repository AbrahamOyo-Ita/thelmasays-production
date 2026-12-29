import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { approveTransfer, getGuestInvoice, submitTransfer } from "@/domain/fin/bank-transfers";
import { cancelRegistration, getCohort, listProgrammes, listPublicCohorts, registerForCohort, registrationForInvoice, saveCohort, saveProgramme, sweepRegistrations, transitionCohort, transitionProgramme } from "@/domain/ops/training";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const origin = "https://staging.example.test";
const actorOf = (u: { id: string; email: string }, aal: "aal1" | "aal2" = "aal2"): UserActor => ({ ...(userActor(u, aal) as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function cohortWith(capacity: number, feeKobo: bigint) {
  const mgr = actorOf(await createUser("unit_manager", "training"), "aal1");
  const unit = (await adminDb().query<{ id: string }>("select id from core.business_units where slug = 'training'")).rows[0]!.id;
  const programmeId = await saveProgramme(mgr, { id: null, unitId: unit, slug: `p-${randomUUID().slice(0, 8)}`, title: "Office Skills", summary: "Hands-on." });
  await transitionProgramme(mgr, programmeId, "published");
  const cohortId = await saveCohort(mgr, { id: null, programmeId, name: "Cohort A", startsOn: day(20), endsOn: day(40), schedule: "Saturdays", location: "Calabar", capacity, feeKobo, closesAt: null });
  await transitionCohort(mgr, cohortId, "open");
  return { mgr, cohortId };
}

function mailbox() {
  const sent: EmailMessage[] = [];
  return { sent, deps: { sendEmail: async (m: EmailMessage) => void sent.push(m), origin } };
}

describe("training registration (TRN-001..003)", () => {
  it("register → held with a pay link → receipt keeps the seat → finance confirms → registered", async () => {
    const { cohortId, mgr } = await cohortWith(3, 6_000_000n);
    expect((await listPublicCohorts()).find((c) => c.cohortId === cohortId)).toMatchObject({ seatsLeft: 3, feeKobo: "6000000", programmeTitle: "Office Skills" });

    const mail = mailbox();
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const r = await registerForCohort({ cohortId, fullName: "Ngozi Private", email, phone: "+2348031234567", idempotencyKey: randomUUID() }, mail.deps);
    expect(r.status).toBe("held");
    expect(r.reference).toMatch(/^TR-[2-9A-Z]{5}$/);
    expect(r.payPath).toMatch(/^\/pay\/INV-\d{4}-\d{6}\?t=[\w-]{43}$/);
    expect(mail.sent[0]).toMatchObject({ to: email, subject: `Your seat is held (${r.reference})` });
    expect(mail.sent[0]!.text).toContain(`${origin}${r.payPath}`);

    const url = new URL(r.payPath!, origin);
    const number = url.pathname.split("/").pop()!;
    const inv = await getGuestInvoice(number, url.searchParams.get("t")!);
    expect(inv).toMatchObject({ outstandingKobo: "6000000", unitName: "Training" });
    expect(await registrationForInvoice(inv!.invoiceId)).toMatchObject({ status: "held", reference: r.reference, programmeTitle: "Office Skills" });

    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(3)]);
    const t = await submitTransfer({ number, token: url.searchParams.get("t")!, file: jpg, claimedKobo: null, paidOn: null, payerName: null, idempotencyKey: randomUUID() },
      { store: memoryStore(), sendEmail: async () => {}, origin });
    expect((await registrationForInvoice(inv!.invoiceId))?.status).toBe("awaiting_review");

    const owner = actorOf(await createUser("owner"));
    const transferId = (await adminDb().query<{ id: string }>("select id from fin.bank_transfers where reference = $1", [t.reference])).rows[0]!.id;
    await approveTransfer(owner, { id: transferId, receivedKobo: 6_000_000n, receivedOn: day(0), bankReference: null, note: null }, { sendEmail: async () => {}, origin });
    expect((await registrationForInvoice(inv!.invoiceId))?.status).toBe("confirmed");

    const cohort = await getCohort(mgr, cohortId);
    // The training manager sees the class list but not money (no finance.read); the owner sees both.
    expect(cohort?.registrations[0]).toMatchObject({ reference: r.reference, status: "confirmed", name: "Ngozi Private", email, paymentStatus: null });
    expect((await getCohort(owner, cohortId))?.registrations[0]?.paymentStatus).toBe("paid");
    expect((await listProgrammes(mgr)).programmes.flatMap((p) => p.cohorts).find((c) => c.id === cohortId)).toMatchObject({ taken: 1, confirmed: 1 });
  });

  it("full cohort → waitlist → a cancellation frees a seat → the sweep emails a 24 hour offer with a pay link", async () => {
    const { cohortId, mgr } = await cohortWith(1, 1_000_000n);
    const mail = mailbox();
    const first = await registerForCohort({ cohortId, fullName: "First Person", email: `${randomUUID().slice(0, 8)}@example.test`, phone: null, idempotencyKey: randomUUID() }, mail.deps);
    const waitEmail = `${randomUUID().slice(0, 8)}@example.test`;
    const second = await registerForCohort({ cohortId, fullName: "Second Person", email: waitEmail, phone: null, idempotencyKey: randomUUID() }, mail.deps);
    expect(second).toMatchObject({ status: "waitlisted", payPath: null });
    expect(mail.sent.find((m) => m.to === waitEmail)?.subject).toBe(`You are on the waitlist (${second.reference})`);

    const firstId = (await adminDb().query<{ id: string }>("select id from ops.registrations where reference = $1", [first.reference])).rows[0]!.id;
    await cancelRegistration(mgr, firstId, "Changed plans");
    const swept = await sweepRegistrations(mail.deps);
    expect(swept.offered).toBeGreaterThanOrEqual(1);
    const offer = mail.sent.find((m) => m.to === waitEmail && m.subject.startsWith("A seat opened"));
    expect(offer?.text).toMatch(new RegExp(`${origin}/pay/INV-\\d{4}-\\d{6}\\?t=`));
  });

  it("free cohorts confirm at once; a second registration with the same email is refused; replays return the same seat", async () => {
    const { cohortId } = await cohortWith(5, 0n);
    const mail = mailbox();
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const key = randomUUID();
    const r = await registerForCohort({ cohortId, fullName: "Free Person", email, phone: null, idempotencyKey: key }, mail.deps);
    expect(r).toMatchObject({ status: "confirmed", payPath: null, replay: false });
    expect(mail.sent[0]?.subject).toBe(`You are registered (${r.reference})`);
    const again = await registerForCohort({ cohortId, fullName: "Free Person", email, phone: null, idempotencyKey: key }, mail.deps);
    expect(again).toMatchObject({ reference: r.reference, replay: true });
    expect(mail.sent).toHaveLength(1);
    await expect(registerForCohort({ cohortId, fullName: "Free Person", email: email.toUpperCase(), phone: null, idempotencyKey: randomUUID() }, mail.deps))
      .rejects.toMatchObject({ code: "DUPLICATE_APPLICATION" });
  });
});
