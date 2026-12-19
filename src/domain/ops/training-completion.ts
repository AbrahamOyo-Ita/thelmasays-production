import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { withTx } from "@/lib/db/server";

/** TRN-004..006: sessions, attendance, the completion rule and certificates. Rules live in the database. */

export type Mark = "present" | "late" | "absent" | "excused";
export const MARKS: Mark[] = ["present", "late", "absent", "excused"];

export type SessionRow = { id: string; title: string; startsAt: Date; marked: number; started: boolean };
export type RosterRow = {
  registrationId: string; reference: string; name: string | null; held: number; attended: number; excused: number; pct: number;
  needsAssessment: boolean; assessmentPassed: boolean | null; eligible: boolean; reason: string | null;
  certificateId: string | null; certificateNumber: string | null; certificateStatus: "valid" | "revoked" | null;
};
export type Completion = {
  programmeId: string; minPct: number; requiresAssessment: boolean; canManage: boolean; canTakeAttendance: boolean;
  sessions: SessionRow[]; roster: RosterRow[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getCompletion(actor: UserActor, cohortId: string): Promise<Completion | null> {
  if (!UUID.test(cohortId)) return null;
  return withTx(actor, async (tx) => {
    const c = (await tx.query<{ programme_id: string; min_attendance_pct: number; requires_assessment: boolean; can_manage: boolean; can_take: boolean }>(
      `select p.id as programme_id, p.min_attendance_pct, p.requires_assessment,
              core.auth_has_permission('training.manage', c.business_unit_id) as can_manage, ops.can_take_attendance(c.business_unit_id) as can_take
       from ops.cohorts c join ops.programmes p on p.id = c.programme_id where c.id = $1`, [cohortId])).rows[0];
    if (!c) return null;
    const sessions = (await tx.query<{ id: string; title: string; starts_at: Date; marked: string; started: boolean }>(
      `select s.id, s.title, s.starts_at, (select count(*) from ops.attendance a where a.session_id = s.id) as marked, s.starts_at <= now() + interval '1 hour' as started
       from ops.cohort_sessions s where s.cohort_id = $1 order by s.starts_at`, [cohortId])).rows;
    const roster = (await tx.query<{
      registration_id: string; reference: string; name: string | null; held: number; attended: number; excused: number; pct: number; needs_assessment: boolean;
      assessment_passed: boolean | null; eligible: boolean; reason: string | null; certificate_id: string | null; certificate_number: string | null; certificate_status: "valid" | "revoked" | null;
    }>("select * from ops.fn_cohort_roster($1)", [cohortId])).rows;
    return {
      programmeId: c.programme_id, minPct: c.min_attendance_pct, requiresAssessment: c.requires_assessment, canManage: c.can_manage, canTakeAttendance: c.can_take,
      sessions: sessions.map((s) => ({ id: s.id, title: s.title, startsAt: s.starts_at, marked: Number(s.marked), started: s.started })),
      roster: roster.map((r) => ({
        registrationId: r.registration_id, reference: r.reference, name: r.name, held: r.held, attended: r.attended, excused: r.excused, pct: r.pct,
        needsAssessment: r.needs_assessment, assessmentPassed: r.assessment_passed, eligible: r.eligible, reason: r.reason,
        certificateId: r.certificate_id, certificateNumber: r.certificate_number, certificateStatus: r.certificate_status,
      })),
    };
  });
}

export type AttendanceSheet = {
  id: string; cohortId: string; cohortName: string; programmeTitle: string; title: string; startsAt: Date; open: boolean;
  people: { registrationId: string; reference: string; name: string | null; mark: Mark | null }[];
};

export async function getAttendanceSheet(actor: UserActor, sessionId: string): Promise<AttendanceSheet | null> {
  if (!UUID.test(sessionId)) return null;
  return withTx(actor, async (tx) => {
    const s = (await tx.query<{ id: string; cohort_id: string; cohort_name: string; title: string; programme_title: string; starts_at: Date; open: boolean }>(
      `select s.id, s.cohort_id, c.name as cohort_name, s.title, p.title as programme_title, s.starts_at, s.starts_at <= now() + interval '1 hour' as open
       from ops.cohort_sessions s join ops.cohorts c on c.id = s.cohort_id join ops.programmes p on p.id = c.programme_id where s.id = $1`, [sessionId])).rows[0];
    if (!s) return null;
    const people = (await tx.query<{ id: string; reference: string; full_name: string | null; mark: Mark | null }>(
      `select r.id, r.reference, cu.full_name, a.mark
       from ops.registrations r left join crm.customers cu on cu.id = r.customer_id
       left join ops.attendance a on a.registration_id = r.id and a.session_id = $1
       where r.cohort_id = $2 and r.status = 'confirmed' order by cu.full_name, r.reference`, [sessionId, s.cohort_id])).rows;
    return {
      id: s.id, cohortId: s.cohort_id, cohortName: s.cohort_name, programmeTitle: s.programme_title, title: s.title, startsAt: s.starts_at, open: s.open,
      people: people.map((p) => ({ registrationId: p.id, reference: p.reference, name: p.full_name, mark: p.mark })),
    };
  });
}

export async function saveSession(actor: UserActor, s: { id: string | null; cohortId: string; startsAt: string; title: string }): Promise<string> {
  return withTx(actor, async (tx) => (await tx.query<{ id: string }>("select ops.fn_save_session($1, $2, $3, $4) as id", [s.id, s.cohortId, s.startsAt, s.title])).rows[0]!.id);
}

export async function deleteSession(actor: UserActor, id: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_delete_session($1)", [id]));
}

export async function recordAttendance(actor: UserActor, sessionId: string, marks: { registrationId: string; mark: Mark }[]): Promise<number> {
  const payload = JSON.stringify(marks.map((m) => ({ registration_id: m.registrationId, mark: m.mark })));
  return withTx(actor, async (tx) => (await tx.query<{ n: number }>("select ops.fn_record_attendance($1, $2::jsonb) as n", [sessionId, payload])).rows[0]!.n);
}

export async function setCompletionRule(actor: UserActor, programmeId: string, pct: number, assessment: boolean): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_set_completion_rule($1, $2, $3)", [programmeId, pct, assessment]));
}

export async function recordAssessment(actor: UserActor, registrationId: string, passed: boolean | null): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_record_assessment($1, $2)", [registrationId, passed]));
}

export async function approveCompletion(actor: UserActor, registrationId: string, overrideReason: string | null): Promise<string> {
  return withTx(actor, async (tx) => (await tx.query<{ n: string }>("select ops.fn_approve_completion($1, $2) as n", [registrationId, overrideReason])).rows[0]!.n);
}

export async function revokeCertificate(actor: UserActor, certificateId: string, reason: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_certificate_transition($1, 'revoked', $2)", [certificateId, reason]));
}

export type VerifiedCertificate = {
  number: string; holderName: string; programme: string; cohort: string; unit: string; completedOn: string; issuedAt: string; status: "valid" | "revoked";
};

export const CERT_NUMBER = /^TC-[2-9A-Z]{5}-[2-9A-Z]{5}$/;

/** Public. Anonymous role, so RLS and grants are the same as for any visitor. */
export async function verifyCertificate(number: string): Promise<VerifiedCertificate | null> {
  const n = number.trim().toUpperCase();
  if (!CERT_NUMBER.test(n)) return null;
  return withTx({ kind: "anon" }, async (tx) => {
    const v = (await tx.query<{ v: Record<string, string> | null }>("select ops.fn_verify_certificate($1) as v", [n])).rows[0]?.v;
    if (!v) return null;
    return {
      number: v.number!, holderName: v.holder_name!, programme: v.programme!, cohort: v.cohort!, unit: v.unit!, completedOn: v.completed_on!,
      issuedAt: v.issued_at!, status: v.status === "revoked" ? "revoked" : "valid",
    };
  });
}
