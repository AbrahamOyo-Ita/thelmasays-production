"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { kickNotifications } from "@/domain/ntf/kick";
import { decideApplication, HERHAVEN_KINDS, matchMentor, saveMentor, setApplicationForm, type ApplicationStatus, type FormField } from "@/domain/ops/herhaven";
import { saveProgramme } from "@/domain/ops/training";
import { getStaffSession } from "@/lib/auth/staff";
import { fromDatabaseError } from "@/lib/db/errors";
import { emailConfigured, sendEmail } from "@/lib/email";

export type HerHavenState = { ok: boolean; message: string; fields?: Record<string, string>; id?: string } | null;

async function live() {
  const s = await getStaffSession();
  return s.mode === "live" ? s.actor : null;
}
const fail = (message: string, fields?: Record<string, string>): HerHavenState => ({ ok: false, message, fields });
const NOT_STAFF = "Sign in with a staff account first.";
const fieldErrors = (issues: { path: PropertyKey[]; message: string }[]) => Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));
async function deps() {
  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return { sendEmail: emailConfigured() ? sendEmail : async () => {}, origin };
}

const programmeInput = z.object({
  unitId: z.uuid(),
  kind: z.enum(HERHAVEN_KINDS as [string, ...string[]], { error: "Choose a type." }),
  title: z.string().trim().min(3, "Give it a title of at least 3 characters.").max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase words joined by hyphens, like mentorship-2027.").min(3).max(80),
  summary: z.string().trim().max(600, "Keep the summary under 600 characters."),
});

/** HHV-001: a HerHaven programme is a programme of one of the six kinds, in the HerHaven business. */
export async function createHerHavenProgrammeAction(_: HerHavenState, form: FormData): Promise<HerHavenState> {
  const parsed = programmeInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error.issues));
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    const id = await saveProgramme(actor, { id: null, ...parsed.data });
    revalidatePath("/admin/herhaven");
    return { ok: true, message: "Programme created as a draft. Add its questions, then publish.", id };
  } catch (e) {
    const err = fromDatabaseError(e);
    return fail(/unique|duplicate/i.test(err.message) ? "That web address is taken. Choose another." : err.message);
  }
}

const fieldSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label: z.string().trim().min(2, "Each question needs a label.").max(120),
  kind: z.enum(["text", "long_text", "choice", "date", "file"]),
  required: z.boolean(),
  help: z.string().trim().max(200),
  options: z.array(z.string().trim().min(1).max(80)).max(12),
});

/** HHV-002: the form arrives as JSON from the builder; the database checks it again. */
export async function saveFormAction(_: HerHavenState, form: FormData): Promise<HerHavenState> {
  const programmeId = z.uuid().safeParse(form.get("programmeId"));
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("fields") ?? "[]"));
  } catch {
    return fail("The questions could not be read. Reload and try again.");
  }
  const fields = z.array(fieldSchema).max(12, "Use up to 12 questions.").safeParse(raw);
  if (!programmeId.success) return fail("Programme not found.");
  if (!fields.success) return fail(fields.error.issues[0]?.message ?? "Check the questions.");
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await setApplicationForm(actor, programmeId.data, fields.data as FormField[]);
    revalidatePath(`/admin/herhaven/programmes/${programmeId.data}`);
    return { ok: true, message: "Questions saved. New applications use them straight away." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

const decisionInput = z.object({
  id: z.uuid(),
  to: z.enum(["under_review", "accepted", "waitlisted", "declined", "withdrawn"]),
  note: z.string().trim().max(1000).optional(),
});

/** HHV-003 */
export async function decideAction(_: HerHavenState, form: FormData): Promise<HerHavenState> {
  const parsed = decisionInput.safeParse({ id: form.get("id"), to: form.get("to"), note: form.get("note") ?? undefined });
  if (!parsed.success) return fail("Choose a decision.");
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await decideApplication(actor, parsed.data.id, parsed.data.to as ApplicationStatus, parsed.data.note || null, await deps());
    kickNotifications();
    revalidatePath("/admin/herhaven");
    revalidatePath(`/admin/herhaven/applications/${parsed.data.id}`);
    const said: Record<string, string> = {
      under_review: "Marked as under review.",
      accepted: "Accepted. The applicant has been emailed, with a pay link if the programme has a fee.",
      waitlisted: "Waitlisted. The applicant has been emailed.",
      declined: "Declined. The applicant has been emailed.",
      withdrawn: "Withdrawn. Any unpaid invoice is voided.",
    };
    return { ok: true, message: said[parsed.data.to]! };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

const mentorInput = z.object({
  unitId: z.uuid(),
  name: z.string().trim().min(2, "Enter the mentor's name.").max(120),
  focus: z.string().trim().max(200),
});

export async function saveMentorAction(_: HerHavenState, form: FormData): Promise<HerHavenState> {
  const parsed = mentorInput.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error.issues));
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await saveMentor(actor, { id: null, unitId: parsed.data.unitId, name: parsed.data.name, focus: parsed.data.focus, active: true });
    revalidatePath("/admin/herhaven");
    return { ok: true, message: "Mentor added." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}

/** HHV-005 */
export async function matchMentorAction(_: HerHavenState, form: FormData): Promise<HerHavenState> {
  const id = z.uuid().safeParse(form.get("id"));
  const mentor = z.uuid({ error: "Choose a mentor." }).safeParse(form.get("mentorId"));
  const reason = String(form.get("reason") ?? "").trim();
  if (!id.success) return fail("Application not found.");
  if (!mentor.success) return fail("Choose a mentor.", { mentorId: "Choose a mentor." });
  if (reason.length < 10) return fail("Say why this match, in at least 10 characters.", { reason: "Say why this match, in at least 10 characters." });
  const actor = await live();
  if (!actor) return fail(NOT_STAFF);
  try {
    await matchMentor(actor, id.data, mentor.data, reason);
    kickNotifications();
    revalidatePath(`/admin/herhaven/applications/${id.data}`);
    return { ok: true, message: "Mentor matched. The applicant has been told." };
  } catch (e) {
    return fail(fromDatabaseError(e).message);
  }
}
