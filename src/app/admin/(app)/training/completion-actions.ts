"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { kickNotifications } from "@/domain/ntf/kick";
import { approveCompletion, deleteSession, MARKS, recordAssessment, recordAttendance, revokeCertificate, saveSession, setCompletionRule, type Mark } from "@/domain/ops/training-completion";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";
import type { TrainingState } from "./actions";

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}
const fail = (message: string, fields?: Record<string, string>): TrainingState => ({ ok: false, message, fields });
const NOT_STAFF = "Sign in with a staff account first.";
const cohortPath = (id: string) => `/admin/training/cohorts/${id}`;

const sessionInput = z.object({
  id: z.union([z.uuid(), z.literal("")]),
  cohortId: z.uuid(),
  title: z.string().trim().min(2, "Name the session, like Week 1.").max(120),
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time."),
});

/** TRN-004: sessions are planned by managers; times are typed in Lagos time. */
export async function saveSessionAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const parsed = sessionInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await saveSession(actor, { id: parsed.data.id || null, cohortId: parsed.data.cohortId, title: parsed.data.title, startsAt: `${parsed.data.startsAt}:00+01:00` });
    revalidatePath(cohortPath(parsed.data.cohortId));
    return { ok: true, message: "Session saved." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

export async function deleteSessionAction(form: FormData): Promise<void> {
  const id = z.uuid().safeParse(form.get("id"));
  const cohort = z.uuid().safeParse(form.get("cohortId"));
  const actor = await live();
  if (!id.success || !cohort.success || !actor) return;
  await deleteSession(actor, id.data).catch(() => {});
  revalidatePath(cohortPath(cohort.data));
}

const markSchema = z.enum(MARKS as [Mark, ...Mark[]]);

/** TRN-004: one save for the whole class list. Unmarked people are left as they were. */
export async function saveAttendanceAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const session = z.uuid().safeParse(form.get("sessionId"));
  const cohort = z.uuid().safeParse(form.get("cohortId"));
  if (!session.success || !cohort.success) return fail("Session not found.");
  const marks: { registrationId: string; mark: Mark }[] = [];
  for (const [k, v] of form.entries()) {
    if (!k.startsWith("mark:")) continue;
    const id = z.uuid().safeParse(k.slice(5));
    const mark = markSchema.safeParse(v);
    if (id.success && mark.success) marks.push({ registrationId: id.data, mark: mark.data });
  }
  if (marks.length === 0) return fail("Mark at least one person, then save.");
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    const n = await recordAttendance(actor, session.data, marks);
    revalidatePath(cohortPath(cohort.data));
    revalidatePath(`${cohortPath(cohort.data)}/sessions/${session.data}`);
    return { ok: true, message: `Attendance saved for ${n} ${n === 1 ? "person" : "people"}.` };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

const ruleInput = z.object({
  programmeId: z.uuid(),
  cohortId: z.uuid(),
  pct: z.coerce.number().int("Use a whole number.").min(0, "From 0 to 100.").max(100, "From 0 to 100."),
});

/** TRN-005 */
export async function completionRuleAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const parsed = ruleInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await setCompletionRule(actor, parsed.data.programmeId, parsed.data.pct, form.get("assessment") === "on");
    revalidatePath(cohortPath(parsed.data.cohortId));
    return { ok: true, message: "Completion rule saved. It applies to every cohort of this programme." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

export async function assessmentAction(form: FormData): Promise<void> {
  const id = z.uuid().safeParse(form.get("registrationId"));
  const cohort = z.uuid().safeParse(form.get("cohortId"));
  const value = form.get("passed");
  const actor = await live();
  if (!id.success || !cohort.success || !actor) return;
  await recordAssessment(actor, id.data, value === "yes" ? true : value === "no" ? false : null).catch(() => {});
  revalidatePath(cohortPath(cohort.data));
}

/** TRN-006: a person approves; below the rule needs a reason that stays on the certificate. */
export async function approveCompletionAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const id = z.uuid().safeParse(form.get("registrationId"));
  const cohort = z.uuid().safeParse(form.get("cohortId"));
  if (!id.success || !cohort.success) return fail("Registration not found.");
  const reason = String(form.get("reason") ?? "").trim() || null;
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    const number = await approveCompletion(actor, id.data, reason);
    kickNotifications();
    revalidatePath(cohortPath(cohort.data));
    return { ok: true, message: `Certificate ${number} issued.`, id: number };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

export async function revokeCertificateAction(_: TrainingState, form: FormData): Promise<TrainingState> {
  const id = z.uuid().safeParse(form.get("certificateId"));
  const cohort = z.uuid().safeParse(form.get("cohortId"));
  const reason = String(form.get("reason") ?? "").trim();
  if (!id.success || !cohort.success) return fail("Certificate not found.");
  if (reason.length < 10) return fail("Say why, in at least 10 characters.", { reason: "Say why, in at least 10 characters." });
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await revokeCertificate(actor, id.data, reason);
    revalidatePath(cohortPath(cohort.data));
    return { ok: true, message: "Certificate revoked. The verify page now says so." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}
