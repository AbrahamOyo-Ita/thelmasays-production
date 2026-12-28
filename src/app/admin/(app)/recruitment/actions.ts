"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { kickNotifications } from "@/domain/ntf/kick";
import {
  bulkMove, interviewOutcome, moveApplication, recordPlacement, revokeShare, saveVacancy, scheduleInterview, shareCandidate, transitionEmployer, transitionVacancy,
} from "@/domain/rec/recruitment";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";
import { parseNairaInput } from "@/lib/money";

export type RecState = { ok: boolean; message: string; fields?: Record<string, string>; id?: string } | null;
const fail = (message: string, fields?: Record<string, string>): RecState => ({ ok: false, message, fields });
const NOT_LIVE = "Connect the database to save recruitment changes.";
async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}
const lagos = (v: string) => new Date(`${v}:00+01:00`);
const refresh = (vacancyId?: string) => {
  revalidatePath("/admin/recruitment");
  if (vacancyId) revalidatePath(`/admin/recruitment/vacancies/${vacancyId}`);
  revalidatePath("/jobs");
};
async function run(fn: () => Promise<unknown>, ok: string, vacancyId?: string): Promise<RecState> {
  try {
    await fn();
    refresh(vacancyId);
    kickNotifications();
    return { ok: true, message: ok };
  } catch (error) {
    return fail(fromDatabaseError(error).message);
  }
}

const money = z.string().trim().transform((v, ctx) => {
  if (!v) return null;
  const k = parseNairaInput(v);
  if (k === null || k <= 0n) { ctx.addIssue({ code: "custom", message: "Enter an amount in naira, like 250,000." }); return z.NEVER; }
  return k;
});
const vacancyInput = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  employerId: z.union([z.literal(""), z.uuid()]),
  title: z.string().trim().min(3, "Name the role.").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase words joined by hyphens, like store-manager-calabar.").min(3).max(90),
  location: z.string().trim().min(2, "Where is the job?").max(120),
  workMode: z.enum(["on_site", "hybrid", "remote"]),
  employmentType: z.enum(["full_time", "part_time", "contract", "temporary", "internship"]),
  salaryMin: money, salaryMax: money,
  salaryPeriod: z.enum(["month", "year"]),
  summary: z.string().trim().max(300, "Keep the summary under 300 characters."),
  description: z.string().max(20000),
  closesAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  showEmployer: z.literal("on").optional(),
  allowReapply: z.literal("on").optional(),
});

/** REC-201 */
export async function saveVacancyAction(_: RecState, form: FormData): Promise<RecState> {
  const p = vacancyInput.safeParse(Object.fromEntries(form));
  if (!p.success) return fail("Check the highlighted fields.", Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
  const d = p.data;
  if (d.salaryMin && d.salaryMax && d.salaryMax < d.salaryMin) return fail("Check the highlighted fields.", { salaryMax: "The top of the range must be at least the bottom." });
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  try {
    const id = await saveVacancy(actor, d.id || null, {
      employerId: d.employerId || null, slug: d.slug, title: d.title, location: d.location, workMode: d.workMode, employmentType: d.employmentType,
      salaryMinKobo: d.salaryMin, salaryMaxKobo: d.salaryMax, salaryPeriod: d.salaryPeriod, summary: d.summary, description: d.description,
      closesAt: d.closesAt ? lagos(`${d.closesAt}T23:59`) : null, showEmployer: d.showEmployer === "on", allowReapply: d.allowReapply === "on",
    });
    refresh(id);
    return { ok: true, message: d.id ? "Saved." : "Vacancy created as a draft.", id };
  } catch (error) {
    const e = fromDatabaseError(error);
    return /address/.test(e.message) ? fail("Check the highlighted fields.", { slug: e.message }) : fail(e.message);
  }
}

export async function vacancyStatusAction(_: RecState, form: FormData): Promise<RecState> {
  const p = z.object({ id: z.uuid(), to: z.enum(["draft", "under_review", "published", "closed", "filled", "archived"]) }).safeParse(Object.fromEntries(form));
  if (!p.success) return fail("Choose an action.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  const msg: Record<string, string> = { published: "Live on the jobs page.", closed: "Closed to new applications.", under_review: "Sent for review.", draft: "Back to draft.", filled: "Marked filled.", archived: "Archived." };
  return run(() => transitionVacancy(actor, p.data.id, p.data.to), msg[p.data.to]!, p.data.id);
}

/** REC-205, REC-209 */
export async function moveAction(_: RecState, form: FormData): Promise<RecState> {
  const p = z.object({
    vacancyId: z.uuid(), ids: z.string().min(1), to: z.enum(["submitted", "screening", "shortlisted", "interview", "offer", "rejected"]),
    reason: z.string().optional(), note: z.string().trim().max(1000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) return fail("Choose a stage.");
  const ids = p.data.ids.split(",").filter((x) => z.uuid().safeParse(x).success);
  if (!ids.length) return fail("Choose at least one application.");
  if (p.data.to === "rejected" && !p.data.reason) return fail("Choose a reason. Every rejection is made by a person and says why.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  return run(() => (ids.length === 1 ? moveApplication(actor, ids[0]!, p.data.to, p.data.reason || null, p.data.note || null) : bulkMove(actor, ids, p.data.to, p.data.reason || null)),
    ids.length === 1 ? "Moved." : `${ids.length} applications moved.`, p.data.vacancyId);
}

/** REC-207 */
export async function interviewAction(_: RecState, form: FormData): Promise<RecState> {
  const p = z.object({ vacancyId: z.uuid(), applicationId: z.uuid(), startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time."),
    mode: z.enum(["in_person", "phone", "video"]), location: z.string().trim().max(300), panel: z.string().trim().max(300) }).safeParse(Object.fromEntries(form));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  const d = p.data;
  return run(() => scheduleInterview(actor, d.applicationId, lagos(d.startsAt), d.mode, d.location, d.panel), "Interview scheduled.", d.vacancyId);
}

export async function outcomeAction(_: RecState, form: FormData): Promise<RecState> {
  const p = z.object({ vacancyId: z.uuid(), interviewId: z.uuid(), outcome: z.enum(["passed", "not_passed", "no_show", "cancelled"]) }).safeParse(Object.fromEntries(form));
  if (!p.success) return fail("Choose an outcome.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  return run(() => interviewOutcome(actor, p.data.interviewId, p.data.outcome), "Outcome saved.", p.data.vacancyId);
}

/** REC-208 */
export async function placementAction(_: RecState, form: FormData): Promise<RecState> {
  const p = z.object({ vacancyId: z.uuid(), applicationId: z.uuid(), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date."),
    feeBasis: z.string().trim().min(2, "Say how the fee is worked out, like 15% of annual salary.").max(300) }).safeParse(Object.fromEntries(form));
  if (!p.success) return fail(p.error.issues[0]!.message);
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  return run(() => recordPlacement(actor, p.data.applicationId, p.data.startDate, p.data.feeBasis), "Placed. Congratulations to everyone.", p.data.vacancyId);
}

/** REC-206 */
export async function shareAction(_: RecState, form: FormData): Promise<RecState> {
  const p = z.object({ vacancyId: z.uuid(), applicationId: z.uuid().optional(), shareId: z.uuid().optional(), scope: z.enum(["profile", "cv", "both"]).optional(),
    days: z.coerce.number().int().min(1).max(90).optional() }).safeParse(Object.fromEntries(form));
  if (!p.success) return fail("Check the share details.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  const d = p.data;
  if (d.shareId) return run(() => revokeShare(actor, d.shareId!), "Share ended. The employer can no longer see this candidate.", d.vacancyId);
  return run(() => shareCandidate(actor, d.applicationId!, d.scope ?? "both", d.days ?? 30), "Shared with the employer.", d.vacancyId);
}

/** REC-002 */
export async function employerStatusAction(_: RecState, form: FormData): Promise<RecState> {
  const p = z.object({ id: z.uuid(), to: z.enum(["under_review", "verified", "rejected", "suspended"]), note: z.string().trim().max(500).optional() }).safeParse(Object.fromEntries(form));
  if (!p.success) return fail("Choose an action.");
  const actor = await live();
  if (!actor) return fail(NOT_LIVE);
  const r = await run(() => transitionEmployer(actor, p.data.id, p.data.to, p.data.note || null), p.data.to === "verified" ? "Verified." : "Updated.");
  revalidatePath("/admin/recruitment/employers");
  return r;
}
