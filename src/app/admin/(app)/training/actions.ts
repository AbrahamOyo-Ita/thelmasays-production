"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { kickNotifications } from "@/domain/ntf/kick";
import { cancelRegistration, saveCohort, saveProgramme, transitionCohort, transitionProgramme } from "@/domain/ops/training";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";
import { parseNairaInput } from "@/lib/money";

export type TrainingState = { ok: boolean; message: string; fields?: Record<string, string>; id?: string } | null;

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}
const fail = (message: string, fields?: Record<string, string>): TrainingState => ({ ok: false, message, fields });
const fieldErrors = (issues: { path: PropertyKey[]; message: string }[]) => Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));

const programmeInput = z.object({
  id: z.union([z.uuid(), z.literal("")]),
  unitId: z.uuid({ error: "Choose a business." }),
  title: z.string().trim().min(3, "Give it a title of at least 3 characters.").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase words joined by hyphens, like hr-basics.").min(3).max(80),
  summary: z.string().trim().max(600, "Keep the summary under 600 characters."),
});

export async function saveProgrammeAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const parsed = programmeInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error.issues));
  const actor = await live();
  if (!actor) return fail("Sign in with a staff account first.");
  try {
    const id = await saveProgramme(actor, { ...parsed.data, id: parsed.data.id || null });
    revalidatePath("/admin/training");
    return { ok: true, message: parsed.data.id ? "Programme saved." : "Programme created as a draft. Publish it when it is ready.", id };
  } catch (e) {
    const err = fromDatabaseError(e);
    return fail(/unique|duplicate/i.test(err.message) ? "That web address is taken. Choose another." : err.message);
  }
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const cohortInput = z.object({
  id: z.union([z.uuid(), z.literal("")]),
  programmeId: z.uuid(),
  name: z.string().trim().min(2, "Name the cohort, like January 2027.").max(80),
  startsOn: day,
  endsOn: day,
  schedule: z.string().trim().max(200),
  location: z.string().trim().max(200),
  capacity: z.coerce.number().int("Seats must be a whole number.").min(1, "At least 1 seat.").max(10000),
  fee: z.string().trim(),
  closesAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)]),
});

export async function saveCohortAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const parsed = cohortInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error.issues));
  const d = parsed.data;
  if (d.endsOn < d.startsOn) return fail("Check the highlighted fields.", { endsOn: "The end date is before the start." });
  const feeKobo = d.fee === "" || d.fee === "0" ? 0n : parseNairaInput(d.fee);
  if (feeKobo === null) return fail("Check the highlighted fields.", { fee: "Enter the fee in naira, like 60,000, or 0 for free." });
  const actor = await live();
  if (!actor) return fail("Sign in with a staff account first.");
  try {
    const id = await saveCohort(actor, {
      id: d.id || null, programmeId: d.programmeId, name: d.name, startsOn: d.startsOn, endsOn: d.endsOn, schedule: d.schedule, location: d.location,
      capacity: d.capacity, feeKobo, closesAt: d.closesAt ? `${d.closesAt}:00+01:00` : null,
    });
    revalidatePath("/admin/training");
    revalidatePath(`/admin/training/cohorts/${id}`);
    return { ok: true, message: d.id ? "Cohort saved." : "Cohort created as a draft. Open registration when it is ready.", id };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

const programmeTo = z.enum(["draft", "published", "archived"]);
export async function programmeStatusAction(form: FormData): Promise<void> {
  const id = z.uuid().safeParse(form.get("id"));
  const to = programmeTo.safeParse(form.get("to"));
  const actor = await live();
  if (!id.success || !to.success || !actor) return;
  await transitionProgramme(actor, id.data, to.data).catch(() => {});
  revalidatePath("/admin/training");
  revalidatePath("/admin/herhaven", "layout");
}

const cohortTo = z.enum(["open", "closed", "running", "completed", "cancelled"]);
export async function cohortStatusAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const id = z.uuid().safeParse(form.get("id"));
  const to = cohortTo.safeParse(form.get("to"));
  if (!id.success || !to.success) return fail("Choose a status.");
  const actor = await live();
  if (!actor) return fail("Sign in with a staff account first.");
  try {
    await transitionCohort(actor, id.data, to.data);
    kickNotifications();
    revalidatePath("/admin/training");
    revalidatePath(`/admin/training/cohorts/${id.data}`);
    return { ok: true, message: "Status updated." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

export async function cancelRegistrationAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const id = z.uuid().safeParse(form.get("id"));
  const cohort = z.uuid().safeParse(form.get("cohortId"));
  const reason = String(form.get("reason") ?? "").trim();
  if (!id.success || !cohort.success) return fail("Registration not found.");
  if (reason.length < 3) return fail("Say why, for the record.", { reason: "Say why, for the record." });
  const actor = await live();
  if (!actor) return fail("Sign in with a staff account first.");
  try {
    await cancelRegistration(actor, id.data, reason);
    kickNotifications();
    revalidatePath(`/admin/training/cohorts/${cohort.data}`);
    return { ok: true, message: "Cancelled. The seat is free again. Refund any payment from Finance." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}
