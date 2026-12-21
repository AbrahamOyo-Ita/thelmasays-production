import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { UserActor } from "@/lib/auth/actor";
import { checkCv } from "@/lib/cv-file";
import { DomainError } from "@/lib/db/errors";
import { withTx, type Actor } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import type { FileStore } from "@/lib/storage";
import { CONSENT_VERSION } from "./schema";
import type { ApplicationStage, EmployerStatus, VacancyStatus, WorkMode } from "./labels";

export type { ApplicationStage, EmployerStatus, VacancyStatus, WorkMode };

const SERVICE: Actor = { kind: "service" };
const ANON: Actor = { kind: "anon" };

// ------------------------------------------------------------------ public (REC-201, REC-202)

export type PublicVacancyCard = {
  slug: string; title: string; location: string; workMode: WorkMode; employmentType: string; salaryMinKobo: string | null; salaryMaxKobo: string | null;
  salaryPeriod: "month" | "year"; currency: string; summary: string; employer: string | null; publishedAt: Date; closesAt: Date | null;
};
export type PublicVacancy = PublicVacancyCard & { id: string; description: string; updatedAt: Date; open: boolean };

export async function listPublicVacancies(): Promise<PublicVacancyCard[]> {
  return withTx(ANON, async (tx) => (await tx.query("select * from rec.fn_public_vacancies()")).rows.map((r) => ({
    slug: r.slug, title: r.title, location: r.location, workMode: r.work_mode, employmentType: r.employment_type, salaryMinKobo: r.salary_min_kobo,
    salaryMaxKobo: r.salary_max_kobo, salaryPeriod: r.salary_period, currency: r.currency, summary: r.summary, employer: r.employer,
    publishedAt: new Date(r.published_at), closesAt: r.closes_at ? new Date(r.closes_at) : null,
  })));
}

export async function getPublicVacancy(slug: string): Promise<PublicVacancy | null> {
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) return null;
  const j = await withTx(ANON, async (tx) => (await tx.query("select rec.fn_public_vacancy($1) as j", [slug])).rows[0]?.j ?? null);
  if (!j) return null;
  return {
    id: j.id, slug: j.slug, title: j.title, location: j.location, workMode: j.work_mode, employmentType: j.employment_type, salaryMinKobo: j.salary_min_kobo,
    salaryMaxKobo: j.salary_max_kobo, salaryPeriod: j.salary_period, currency: j.currency, summary: j.summary, description: j.description, employer: j.employer,
    publishedAt: new Date(j.published_at), closesAt: j.closes_at ? new Date(j.closes_at) : null, updatedAt: new Date(j.updated_at), open: j.open,
  };
}

export type ApplyInput = {
  vacancyId: string; fullName: string; email: string; phone: string | null; location: string; coverNote: string; cv: Uint8Array; idempotencyKey: string;
};

/** REC-103, REC-104: store the CV privately under a random name, then record the application with that exact version. */
export async function applyForVacancy(input: ApplyInput, deps: { store: FileStore | null; sendEmail: SendEmail; origin: string }) {
  const check = checkCv(input.cv);
  if (!check.ok) throw new DomainError("VALIDATION_FAILED", check.message, { cv: check.message });
  if (!deps.store) throw new DomainError("SERVICE_UNAVAILABLE", "Applications are not open just now. Try again later.");
  const path = `cvs/${randomUUID()}.${check.kind.ext}`;
  await deps.store.put(path, input.cv, check.kind.type);
  const r = await withTx(SERVICE, async (tx) => (await tx.query<{ application_id: string; reference: string; created: boolean }>(
    "select * from rec.fn_apply($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
    [input.vacancyId, input.fullName, input.email, input.phone, input.location, input.coverNote, path,
      createHash("sha256").update(input.cv).digest(), check.kind.type, input.cv.byteLength, CONSENT_VERSION, input.idempotencyKey],
  )).rows[0]!);
  if (r.created) {
    const title = await withTx(SERVICE, async (tx) => (await tx.query<{ title: string }>("select title from rec.vacancies where id = $1", [input.vacancyId])).rows[0]?.title ?? "the role");
    await deps.sendEmail({
      to: input.email,
      subject: `Application received: ${r.reference}`,
      text: `Thank you for applying for ${title}. Your reference is ${r.reference}.\n\nWe read every application. Follow its progress any time by signing in with this email at ${deps.origin}/account.\n\nRecruitment Academy, ThelmaSays`,
    }).catch(() => {});
  }
  return { reference: r.reference, replay: !r.created };
}

export type EmployerInput = { organisation: string; contactName: string; email: string; phone: string | null; industry: string; location: string; cacNumber: string; idempotencyKey: string };

/** REC-001: always answers the same way, so the form never reveals which organisations are registered. */
export async function registerEmployer(input: EmployerInput, deps: { sendEmail: SendEmail; origin: string }): Promise<void> {
  const r = await withTx(SERVICE, async (tx) => (await tx.query<{ reference: string | null; created: boolean }>(
    "select * from rec.fn_register_employer($1, $2, $3, $4, $5, $6, $7, $8)",
    [input.organisation, input.contactName, input.email, input.phone, input.industry, input.location, input.cacNumber, input.idempotencyKey],
  )).rows[0]!);
  if (r.created && r.reference) {
    await deps.sendEmail({
      to: input.email,
      subject: `We received your employer details: ${r.reference}`,
      text: `Thank you, ${input.contactName}. We check every employer before their vacancies go live, usually within 2 working days.\n\nOnce verified, sign in with this email at ${deps.origin}/account to see your vacancies and the candidates we share with you.\n\nRecruitment Academy, ThelmaSays`,
    }).catch(() => {});
  }
}

// ------------------------------------------------------------------ staff

export type Rights = { write: boolean; publish: boolean; candidates: boolean; share: boolean };
const RIGHTS = `select rec.can('recruitment.pipeline.write') as write, rec.can('recruitment.vacancy.publish') as publish,
  rec.can('recruitment.candidate.read') as candidates, rec.can('recruitment.candidate.share') as share`;

export type VacancyRow = { id: string; slug: string; title: string; status: VacancyStatus; employer: string | null; location: string; applications: number; active: number; updatedAt: Date };
export type EmployerRow = { id: string; reference: string; organisation: string; contactName: string; email: string; phone: string | null; industry: string; location: string; cacNumber: string | null; status: EmployerStatus; createdAt: Date };

export async function recruitmentOverview(actor: UserActor): Promise<{ rights: Rights; vacancies: VacancyRow[]; employers: EmployerRow[] }> {
  return withTx(actor, async (tx) => {
    const rights = (await tx.query<Rights>(RIGHTS)).rows[0]!;
    if (!rights.write) return { rights, vacancies: [], employers: [] };
    const vacancies = (await tx.query(
      `select v.id, v.slug, v.title, v.status, e.organisation as employer, v.location, v.updated_at,
         (select count(*)::int from rec.applications a where a.vacancy_id = v.id) as applications,
         (select count(*)::int from rec.applications a where a.vacancy_id = v.id and a.stage not in ('placed', 'rejected', 'withdrawn')) as active
       from rec.vacancies v left join rec.employers e on e.id = v.employer_id
       order by case v.status when 'published' then 0 when 'under_review' then 1 when 'draft' then 2 else 3 end, v.updated_at desc limit 200`)).rows;
    const employers = (await tx.query("select * from rec.employers order by case status when 'pending' then 0 when 'under_review' then 1 else 2 end, created_at desc limit 300")).rows;
    return {
      rights,
      vacancies: vacancies.map((v) => ({ id: v.id, slug: v.slug, title: v.title, status: v.status, employer: v.employer, location: v.location, applications: v.applications, active: v.active, updatedAt: v.updated_at })),
      employers: employers.map(toEmployer),
    };
  });
}

const toEmployer = (e: Record<string, unknown>): EmployerRow => ({
  id: e.id as string, reference: e.reference as string, organisation: e.organisation as string, contactName: e.contact_name as string, email: e.email as string,
  phone: e.phone_e164 as string | null, industry: e.industry as string, location: e.location as string, cacNumber: e.cac_number as string | null,
  status: e.status as EmployerStatus, createdAt: e.created_at as Date,
});

export type VacancyInput = {
  employerId: string | null; slug: string; title: string; location: string; workMode: WorkMode; employmentType: string; salaryMinKobo: bigint | null; salaryMaxKobo: bigint | null;
  salaryPeriod: "month" | "year"; summary: string; description: string; closesAt: Date | null; showEmployer: boolean; allowReapply: boolean;
};

export type BoardCard = {
  id: string; reference: string; name: string; email: string; phone: string | null; location: string; stage: ApplicationStage; coverNote: string; createdAt: Date;
  rejectionReason: string | null; interview: { id: string; startsAt: Date; mode: string; location: string; outcome: string } | null; share: { id: string; scope: string; expiresAt: Date } | null;
  placement: { startDate: string; feeBasis: string } | null;
};
export type VacancyDetail = VacancyInput & { id: string; status: VacancyStatus; publishedAt: Date | null; employer: string | null; employerVerified: boolean };

export async function getVacancyBoard(actor: UserActor, id: string): Promise<{ rights: Rights; vacancy: VacancyDetail; cards: BoardCard[] | null; employers: { id: string; name: string }[] } | null> {
  return withTx(actor, async (tx) => {
    const rights = (await tx.query<Rights>(RIGHTS)).rows[0]!;
    const v = (await tx.query(
      `select v.*, e.organisation, e.status as employer_status from rec.vacancies v left join rec.employers e on e.id = v.employer_id where v.id = $1`, [id])).rows[0];
    if (!v) return null;
    const employers = (await tx.query<{ id: string; name: string }>("select id, organisation as name from rec.employers where status in ('verified', 'pending', 'under_review') order by organisation")).rows;
    let cards: BoardCard[] | null = null;
    if (rights.candidates) {
      cards = (await tx.query(
        `select a.id, a.reference, c.full_name, c.email, c.phone_e164, c.location, a.stage, a.cover_note, a.created_at, a.rejection_reason,
           (select jsonb_build_object('id', i.id, 'starts_at', i.starts_at, 'mode', i.mode, 'location', i.location, 'outcome', i.outcome)
              from rec.interviews i where i.application_id = a.id order by i.starts_at desc limit 1) as interview,
           (select jsonb_build_object('id', s.id, 'scope', s.scope, 'expires_at', s.expires_at) from rec.candidate_shares s
              where s.application_id = a.id and s.revoked_at is null and s.expires_at > now() limit 1) as share,
           (select jsonb_build_object('start_date', p.start_date, 'fee_basis', p.fee_basis) from rec.placements p where p.application_id = a.id) as placement
         from rec.applications a join rec.candidates c on c.id = a.candidate_id where a.vacancy_id = $1 order by a.created_at`, [id])).rows.map((r) => ({
        id: r.id, reference: r.reference, name: r.full_name, email: r.email, phone: r.phone_e164, location: r.location, stage: r.stage, coverNote: r.cover_note,
        createdAt: r.created_at, rejectionReason: r.rejection_reason,
        interview: r.interview ? { id: r.interview.id, startsAt: new Date(r.interview.starts_at), mode: r.interview.mode, location: r.interview.location, outcome: r.interview.outcome } : null,
        share: r.share ? { id: r.share.id, scope: r.share.scope, expiresAt: new Date(r.share.expires_at) } : null,
        placement: r.placement ? { startDate: r.placement.start_date, feeBasis: r.placement.fee_basis } : null,
      }));
    }
    return {
      rights, employers, cards,
      vacancy: {
        id: v.id, status: v.status, publishedAt: v.published_at, employer: v.organisation, employerVerified: v.employer_status === "verified",
        employerId: v.employer_id, slug: v.slug, title: v.title, location: v.location, workMode: v.work_mode, employmentType: v.employment_type,
        salaryMinKobo: v.salary_min_kobo === null ? null : BigInt(v.salary_min_kobo), salaryMaxKobo: v.salary_max_kobo === null ? null : BigInt(v.salary_max_kobo),
        salaryPeriod: v.salary_period, summary: v.summary, description: v.description, closesAt: v.closes_at, showEmployer: v.show_employer, allowReapply: v.allow_reapply,
      },
    };
  });
}

export async function listEmployersForForm(actor: UserActor): Promise<{ id: string; name: string }[]> {
  return withTx(actor, async (tx) => (await tx.query<{ id: string; name: string }>("select id, organisation as name from rec.employers where status <> 'rejected' order by organisation")).rows);
}

export async function saveVacancy(actor: UserActor, id: string | null, d: VacancyInput): Promise<string> {
  return withTx(actor, async (tx) => (await tx.query<{ id: string }>(
    "select rec.fn_save_vacancy($1, $2, $3, $4, $5, $6::rec.work_mode, $7, $8, $9, $10, $11, $12, $13, $14, $15) as id",
    [id, d.employerId, d.slug, d.title, d.location, d.workMode, d.employmentType, d.salaryMinKobo?.toString() ?? null, d.salaryMaxKobo?.toString() ?? null,
      d.salaryPeriod, d.summary, d.description, d.closesAt, d.showEmployer, d.allowReapply])).rows[0]!.id);
}

const call = (sql: string) => async (actor: UserActor, ...args: unknown[]) => { await withTx(actor, (tx) => tx.query(sql, args)); };
export const transitionVacancy = call("select rec.fn_vacancy_transition($1, $2::rec.vacancy_status)") as (a: UserActor, id: string, to: VacancyStatus) => Promise<void>;
export const transitionEmployer = call("select rec.fn_employer_transition($1, $2::rec.employer_status, $3)") as (a: UserActor, id: string, to: EmployerStatus, note: string | null) => Promise<void>;
export const moveApplication = call("select rec.fn_application_transition($1, $2::rec.application_stage, $3, $4)") as
  (a: UserActor, id: string, to: ApplicationStage, reason: string | null, note: string | null) => Promise<void>;
export const bulkMove = call("select rec.fn_bulk_move($1::uuid[], $2::rec.application_stage, $3)") as (a: UserActor, ids: string[], to: ApplicationStage, reason: string | null) => Promise<void>;
export const scheduleInterview = call("select rec.fn_schedule_interview($1, $2, $3, $4, $5)") as
  (a: UserActor, applicationId: string, startsAt: Date, mode: string, location: string, panel: string) => Promise<void>;
export const interviewOutcome = call("select rec.fn_interview_outcome($1, $2)") as (a: UserActor, interviewId: string, outcome: string) => Promise<void>;
export const recordPlacement = call("select rec.fn_record_placement($1, $2::date, $3)") as (a: UserActor, applicationId: string, start: string, feeBasis: string) => Promise<void>;
export const shareCandidate = call("select rec.fn_share_candidate($1, $2, $3)") as (a: UserActor, applicationId: string, scope: string, days: number) => Promise<void>;
export const revokeShare = call("select rec.fn_revoke_share($1)") as (a: UserActor, shareId: string) => Promise<void>;

export async function cvLink(actor: UserActor, applicationId: string, store: FileStore): Promise<string | null> {
  const path = await withTx(actor, async (tx) => (await tx.query<{ p: string }>("select rec.fn_cv_path($1) as p", [applicationId])).rows[0]?.p ?? null).catch(() => null);
  return path ? store.signedUrl(path, 300) : null;
}

// ------------------------------------------------------------------ portals

export type MyApplication = { id: string; reference: string; vacancy: string; slug: string; label: string; open: boolean; createdAt: Date;
  interview: { startsAt: Date; mode: string; location: string } | null };

export async function listMyApplications(actor: UserActor): Promise<MyApplication[]> {
  const rows = await withTx(actor, async (tx) => (await tx.query("select rec.fn_my_applications() as j")).rows[0]!.j as Record<string, never>[]);
  return rows.map((r: Record<string, unknown>) => {
    const i = r.interview as { starts_at: string; mode: string; location: string } | null;
    return {
      id: r.id as string, reference: r.reference as string, vacancy: r.vacancy as string, slug: r.slug as string, label: r.label as string, open: r.open as boolean,
      createdAt: new Date(r.created_at as string), interview: i ? { startsAt: new Date(i.starts_at), mode: i.mode, location: i.location } : null,
    };
  });
}

export const withdrawMyApplication = call("select rec.fn_withdraw_my_application($1)") as (a: UserActor, id: string) => Promise<void>;

export type MyEmployer = {
  reference: string; organisation: string; status: EmployerStatus;
  vacancies: { title: string; slug: string; status: VacancyStatus; applications: number }[];
  shared: { shareId: string; name: string; location: string; vacancy: string; scope: string; expiresAt: Date; stage: ApplicationStage }[];
};

export async function getMyEmployer(actor: UserActor): Promise<MyEmployer | null> {
  const j = await withTx(actor, async (tx) => (await tx.query("select rec.fn_my_employer() as j")).rows[0]?.j ?? null);
  if (!j) return null;
  return {
    reference: j.reference, organisation: j.organisation, status: j.status, vacancies: j.vacancies,
    shared: (j.shared as Record<string, string>[]).map((s) => ({ shareId: s.share_id!, name: s.name!, location: s.location!, vacancy: s.vacancy!, scope: s.scope!,
      expiresAt: new Date(s.expires_at!), stage: s.stage as ApplicationStage })),
  };
}

export async function sharedCvLink(actor: UserActor, shareId: string, store: FileStore): Promise<string | null> {
  const path = await withTx(actor, async (tx) => (await tx.query<{ p: string }>("select rec.fn_shared_cv_path($1) as p", [shareId])).rows[0]?.p ?? null).catch(() => null);
  return path ? store.signedUrl(path, 300) : null;
}
