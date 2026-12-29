import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  applyForVacancy, cvLink, getMyEmployer, getPublicVacancy, getVacancyBoard, listMyApplications, moveApplication, recordPlacement, recruitmentOverview,
  registerEmployer, saveVacancy, scheduleInterview, shareCandidate, sharedCvLink, transitionEmployer, transitionVacancy, withdrawMyApplication,
} from "@/domain/rec/recruitment";
import type { UserActor } from "@/lib/auth/actor";
import type { EmailMessage } from "@/lib/email";
import { memoryStore } from "@/lib/storage";
import { adminDb, closeAdmin, createUser, userActor } from "./helpers";

afterAll(closeAdmin);

const actorOf = (u: { id: string; email: string }, aal: "aal1" | "aal2" = "aal1"): UserActor => ({ ...(userActor(u, aal) as Extract<ReturnType<typeof userActor>, { kind: "user" }>), authenticatedAt: Date.now() });
const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, ...new Array(64).fill(32)]);
const deps = (sent: EmailMessage[], store = memoryStore()) => ({ store, sendEmail: async (m: EmailMessage) => void sent.push(m), origin: "https://staging.example.test" });

describe("recruitment (REC-001..209)", () => {
  it("employer verified, vacancy live, application with CV, pipeline, share, placement; each side sees only its part", async () => {
    const tag = randomUUID().slice(0, 6);
    const mgr = actorOf(await createUser("recruitment_manager", "recruitment", "Manager"), "aal2");
    const rc = actorOf(await createUser("recruiter", "recruitment", "Recruiter"), "aal2");
    const sent: EmailMessage[] = [];
    const store = memoryStore();

    const empUser = await createUser(undefined, undefined, "Employer");
    await registerEmployer({ organisation: `Acme ${tag}`, contactName: "Hauwa", email: empUser.email, phone: null, industry: "Retail", location: "Calabar", cacNumber: "", idempotencyKey: randomUUID() }, deps(sent));
    expect(sent.at(-1)?.subject).toMatch(/^We received your employer details \(EM-/);
    const employer = (await recruitmentOverview(mgr)).employers.find((e) => e.organisation === `Acme ${tag}`)!;
    await transitionEmployer(mgr, employer.id, "verified", null);

    const slug = `store-manager-${tag}`;
    const vid = await saveVacancy(rc, null, { employerId: employer.id, slug, title: "Store manager", location: "Calabar", workMode: "on_site", employmentType: "full_time",
      salaryMinKobo: 25_000_000n, salaryMaxKobo: 40_000_000n, salaryPeriod: "month", summary: "Lead a busy retail floor of twelve people.",
      description: "You will run the store day to day. ".repeat(5), closesAt: null, showEmployer: false, allowReapply: false });
    await expect(transitionVacancy(rc, vid, "published")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await transitionVacancy(mgr, vid, "published");
    const pub = await getPublicVacancy(slug);
    expect(pub).toMatchObject({ title: "Store manager", employer: null, open: true, salaryMinKobo: "25000000" });

    const candidate = await createUser(undefined, undefined, "Ada");
    const r = await applyForVacancy({ vacancyId: vid, fullName: "Ada Obi", email: candidate.email, phone: null, location: "Calabar", coverNote: "Hello", cv: pdf, idempotencyKey: randomUUID() }, deps(sent, store));
    expect(r.reference).toMatch(/^JA-/);
    expect([...store.files.keys()].some((k) => k.startsWith("cvs/"))).toBe(true);
    await expect(applyForVacancy({ vacancyId: vid, fullName: "Ada Obi", email: candidate.email, phone: null, location: "", coverNote: "", cv: pdf, idempotencyKey: randomUUID() }, deps(sent, store)))
      .rejects.toMatchObject({ code: "DUPLICATE_APPLICATION" });
    await expect(applyForVacancy({ vacancyId: vid, fullName: "Bad", email: "bad@example.test", phone: null, location: "", coverNote: "", cv: new Uint8Array([1, 2, 3]), idempotencyKey: randomUUID() }, deps(sent, store)))
      .rejects.toMatchObject({ code: "VALIDATION_FAILED" });

    const board = (await getVacancyBoard(rc, vid))!;
    const card = board.cards!.find((c) => c.reference === r.reference)!;
    expect(card.stage).toBe("submitted");
    expect(await cvLink(rc, card.id, store)).toMatch(/^data:application\/pdf/);
    expect((await getVacancyBoard(actorOf(await createUser("recruiter", "recruitment", "No MFA"), "aal1"), vid))!.cards).toBeNull();

    await moveApplication(rc, card.id, "shortlisted", null, null);
    await expect(moveApplication(rc, card.id, "rejected", null, null)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await scheduleInterview(rc, card.id, new Date(Date.now() + 86_400_000), "in_person", "Office", "Hauwa");
    expect((await listMyApplications(actorOf(candidate)))[0]).toMatchObject({ label: "Interview", open: true });

    await shareCandidate(mgr, card.id, "both", 30);
    const view = (await getMyEmployer(actorOf(empUser)))!;
    expect(view.shared).toHaveLength(1);
    expect(view.shared[0]!.name).toBe("Ada Obi");
    expect(await sharedCvLink(actorOf(empUser), view.shared[0]!.shareId, store)).toMatch(/^data:/);
    expect(await sharedCvLink(actorOf(candidate), view.shared[0]!.shareId, store)).toBeNull();
    expect(Number((await adminDb().query("select count(*) from audit.log where action = 'cv.viewed_by_employer'")).rows[0].count)).toBeGreaterThan(0);

    await moveApplication(rc, card.id, "offer", null, null);
    await recordPlacement(rc, card.id, "2027-02-01", "15% of first-year salary");
    expect((await listMyApplications(actorOf(candidate)))[0]).toMatchObject({ label: "Hired", open: false });
  });

  it("the candidate withdraws; staff of other businesses see nothing", async () => {
    const tag = randomUUID().slice(0, 6);
    const mgr = actorOf(await createUser("recruitment_manager", "recruitment", "Manager"), "aal2");
    const vid = await saveVacancy(mgr, null, { employerId: null, slug: `assistant-${tag}`, title: "Assistant", location: "Calabar", workMode: "hybrid", employmentType: "contract",
      salaryMinKobo: null, salaryMaxKobo: null, salaryPeriod: "month", summary: "Help run events across the year.", description: "Plan, book and keep lists. ".repeat(6),
      closesAt: null, showEmployer: false, allowReapply: false });
    await transitionVacancy(mgr, vid, "published");
    const candidate = await createUser(undefined, undefined, "Bisi");
    await applyForVacancy({ vacancyId: vid, fullName: "Bisi Ade", email: candidate.email, phone: null, location: "", coverNote: "", cv: pdf, idempotencyKey: randomUUID() }, deps([]));
    const mine = await listMyApplications(actorOf(candidate));
    await withdrawMyApplication(actorOf(candidate), mine[0]!.id);
    expect((await listMyApplications(actorOf(candidate)))[0]!.label).toBe("Withdrawn");
    const cc = actorOf(await createUser("unit_manager", "crystal-clean", "CC"), "aal2");
    expect((await recruitmentOverview(cc)).rights.write).toBe(false);
    expect(await getVacancyBoard(cc, vid)).toBeNull();
  });
});
