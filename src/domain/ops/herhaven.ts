import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx, type Actor, type Tx } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import { guestInvoicePath, newGuestToken } from "@/lib/guest-token";
import { checkReceipt } from "@/lib/receipt-file";
import type { FileStore } from "@/lib/storage";
import { formatDay } from "./training";

/** HHV-001..005: HerHaven applications on the shared programme engine. Rules and checks live in the database. */

const SERVICE: Actor = { kind: "service" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type HerHavenKind = "mentorship" | "leadership" | "membership" | "workshop" | "networking" | "initiative";
export const HERHAVEN_KINDS: HerHavenKind[] = ["mentorship", "leadership", "membership", "workshop", "networking", "initiative"];
export const KIND_LABEL: Record<HerHavenKind, string> = {
  mentorship: "Mentorship", leadership: "Leadership", membership: "Membership", workshop: "Workshop", networking: "Networking", initiative: "Initiative",
};

export type FieldKind = "text" | "long_text" | "choice" | "date" | "file";
export type FormField = { id: string; label: string; kind: FieldKind; required: boolean; help: string; options: string[] };
export type ApplicationStatus = "submitted" | "under_review" | "accepted" | "waitlisted" | "declined" | "withdrawn";

export type PublicProgramme = {
  cohortId: string; slug: string; title: string; summary: string; kind: HerHavenKind; cohortName: string; startsOn: string; endsOn: string;
  schedule: string; location: string; feeKobo: string; placesLeft: number; closesAt: Date | null; form: FormField[];
};

const dateOnly = (d: Date | string) => (typeof d === "string" ? d.slice(0, 10) : d.toISOString().slice(0, 10));

export async function listPublicHerHaven(): Promise<PublicProgramme[]> {
  return withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{
      cohort_id: string; programme_slug: string; programme_title: string; programme_summary: string; kind: HerHavenKind; cohort_name: string;
      starts_on: Date | string; ends_on: Date | string; schedule: string; location: string; fee_kobo: string; places_left: number; closes_at: Date | null; form: FormField[];
    }>("select * from ops.fn_public_herhaven()");
    return rows.map((r) => ({
      cohortId: r.cohort_id, slug: r.programme_slug, title: r.programme_title, summary: r.programme_summary, kind: r.kind, cohortName: r.cohort_name,
      startsOn: dateOnly(r.starts_on), endsOn: dateOnly(r.ends_on), schedule: r.schedule, location: r.location, feeKobo: String(r.fee_kobo),
      placesLeft: r.places_left, closesAt: r.closes_at, form: r.form,
    }));
  });
}

// ---------------------------------------------------------------- apply (public, through the route handler)

export type ApplyInput = {
  cohortId: string; fullName: string; email: string; phone: string | null; idempotencyKey: string;
  answers: { id: string; value: string }[];
  files: { id: string; bytes: Uint8Array }[];
};
export type HerHavenDeps = { sendEmail: SendEmail; origin: string; store: FileStore | null };

export async function applyToCohort(input: ApplyInput, deps: HerHavenDeps): Promise<{ reference: string; replay: boolean }> {
  if (!UUID.test(input.cohortId)) throw new DomainError("NOT_FOUND", "This programme is not taking applications.");
  const answers = [...input.answers];
  // A retried request returns the first result without storing its files twice.
  const earlier = await withTx(SERVICE, async (tx) =>
    (await tx.query<{ reference: string }>("select reference from ops.applications where idempotency_key = $1", [input.idempotencyKey])).rows[0]);
  if (earlier) return { reference: earlier.reference, replay: true };
  if (input.files.length) {
    if (!deps.store) throw new DomainError("SERVICE_UNAVAILABLE", "File uploads are not available yet. Apply without the file, or message us.");
    // Files are checked by their bytes and stored privately under a random folder; only the path goes into the answer.
    const folder = crypto.randomUUID();
    for (const f of input.files) {
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(f.id)) continue;
      const check = checkReceipt(f.bytes);
      if (!check.ok) throw new DomainError("VALIDATION_FAILED", check.message.replace("of your receipt", ""), { [f.id]: check.message });
      const path = `applications/${folder}/${f.id}.${check.kind.ext}`;
      await deps.store.put(path, f.bytes, check.kind.type);
      answers.push({ id: f.id, value: path });
    }
  }
  const r = await withTx(SERVICE, async (tx) => {
    const row = (await tx.query<{ application_id: string; reference: string; created: boolean }>(
      "select * from ops.fn_apply($1, $2, $3, $4, $5::jsonb, $6)",
      [input.cohortId, input.fullName, input.email, input.phone, JSON.stringify(answers), input.idempotencyKey],
    )).rows[0]!;
    const what = (await tx.query<{ title: string; name: string; unit: string }>(
      `select p.title, c.name, u.name as unit from ops.cohorts c join ops.programmes p on p.id = c.programme_id join core.business_units u on u.id = c.business_unit_id where c.id = $1`,
      [input.cohortId])).rows[0]!;
    return { row, what };
  });
  if (r.row.created) {
    await deps.sendEmail({
      to: input.email,
      subject: `We received your application: ${r.row.reference}`,
      text: `Thank you for applying to ${r.what.title}, ${r.what.name}.\n\nA person reads every application. We will email you when there is a decision, usually within 10 working days.\n\nReference: ${r.row.reference}\n${r.what.unit}, ThelmaSays`,
    }).catch((e) => console.error("application email failed", (e as { code?: string }).code ?? "unknown"));
  }
  return { reference: r.row.reference, replay: !r.row.created };
}

// ---------------------------------------------------------------- staff: review

export type ApplicationRow = {
  id: string; reference: string; name: string | null; programme: string; kind: HerHavenKind; cohort: string; status: ApplicationStatus;
  createdAt: Date; paid: boolean | null; mentor: string | null;
};

export async function listApplications(actor: UserActor, f: { status?: string; cohort?: string } = {}): Promise<ApplicationRow[]> {
  const status = f.status && ["submitted", "under_review", "accepted", "waitlisted", "declined", "withdrawn"].includes(f.status) ? f.status : null;
  const cohort = f.cohort && UUID.test(f.cohort) ? f.cohort : null;
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string; reference: string; full_name: string | null; title: string; kind: HerHavenKind; cohort: string; status: ApplicationStatus; created_at: Date; paid: boolean | null; mentor: string | null }>(
      `select a.id, a.reference, cu.full_name, p.title, p.kind, c.name as cohort, a.status, a.created_at,
              ops.application_paid(a.id) as paid,
              (select m.full_name from ops.mentor_matches mm join ops.mentors m on m.id = mm.mentor_id where mm.application_id = a.id and mm.ended_at is null) as mentor
       from ops.applications a join ops.programmes p on p.id = a.programme_id join ops.cohorts c on c.id = a.cohort_id
       left join crm.customers cu on cu.id = a.customer_id
       where ($1::ops.application_status is null or a.status = $1) and ($2::uuid is null or a.cohort_id = $2)
       order by a.status in ('submitted', 'under_review') desc, a.created_at desc limit 200`, [status, cohort]);
    return rows.map((r) => ({ id: r.id, reference: r.reference, name: r.full_name, programme: r.title, kind: r.kind, cohort: r.cohort, status: r.status, createdAt: r.created_at, paid: r.paid, mentor: r.mentor }));
  });
}

export type ApplicationDetail = {
  id: string; reference: string; status: ApplicationStatus; name: string | null; email: string; phone: string | null; programme: string; kind: HerHavenKind;
  cohortId: string; cohort: string; feeKobo: string; createdAt: Date; decisionNote: string | null; canDecide: boolean;
  answers: { id: string; label: string; kind: FieldKind; value: string }[];
  history: { from: string | null; to: string; note: string | null; at: Date }[];
  billed: boolean; paid: boolean | null;
  invoice: { number: string; totalKobo: string; outstandingKobo: string } | null;
  mentors: { id: string; name: string; focus: string }[];
  match: { mentor: string; reason: string; at: Date } | null;
  next: ApplicationStatus[];
};

export async function getApplication(actor: UserActor, id: string): Promise<ApplicationDetail | null> {
  if (!UUID.test(id)) return null;
  return withTx(actor, async (tx) => {
    const a = (await tx.query<{
      id: string; reference: string; status: ApplicationStatus; full_name: string | null; email: string; phone_e164: string | null; title: string; kind: HerHavenKind;
      cohort_id: string; cohort: string; fee_kobo: string; created_at: Date; decision_note: string | null; answers: ApplicationDetail["answers"]; can_decide: boolean;
      business_unit_id: string; invoice_id: string | null; paid: boolean | null;
    }>(
      `select a.id, a.reference, a.status, cu.full_name, a.email, cu.phone_e164, p.title, p.kind, c.id as cohort_id, c.name as cohort, c.fee_kobo, a.created_at,
              a.decision_note, a.answers, core.auth_has_permission('herhaven.manage', a.business_unit_id) as can_decide, a.business_unit_id, a.invoice_id,
              ops.application_paid(a.id) as paid
       from ops.applications a join ops.programmes p on p.id = a.programme_id join ops.cohorts c on c.id = a.cohort_id
       left join crm.customers cu on cu.id = a.customer_id where a.id = $1`, [id])).rows[0];
    if (!a) return null;
    const history = (await tx.query<{ from_status: string | null; to_status: string; note: string | null; created_at: Date }>(
      "select from_status, to_status, note, created_at from ops.application_status_history where application_id = $1 order by created_at", [id])).rows;
    const next = (await tx.query<{ to_status: ApplicationStatus }>("select to_status from ops.application_transitions where from_status = $1 order by to_status", [a.status])).rows.map((r) => r.to_status);
    const invoice = a.invoice_id
      ? (await tx.query<{ number: string; total_kobo: string; outstanding_kobo: string }>(
          "select i.number, b.total_kobo::text, b.outstanding_kobo::text from fin.invoices i join fin.invoice_balance b on b.invoice_id = i.id where i.id = $1", [a.invoice_id])).rows[0] ?? null
      : null;
    const mentors = a.kind === "mentorship"
      ? (await tx.query<{ id: string; full_name: string; focus: string }>("select id, full_name, focus from ops.mentors where business_unit_id = $1 and active order by full_name", [a.business_unit_id])).rows
      : [];
    const match = (await tx.query<{ full_name: string; reason: string; created_at: Date }>(
      "select m.full_name, mm.reason, mm.created_at from ops.mentor_matches mm join ops.mentors m on m.id = mm.mentor_id where mm.application_id = $1 and mm.ended_at is null", [id])).rows[0];
    return {
      id: a.id, reference: a.reference, status: a.status, name: a.full_name, email: a.email, phone: a.phone_e164, programme: a.title, kind: a.kind,
      cohortId: a.cohort_id, cohort: a.cohort, feeKobo: String(a.fee_kobo), createdAt: a.created_at, decisionNote: a.decision_note, canDecide: a.can_decide,
      answers: a.answers, history: history.map((h) => ({ from: h.from_status, to: h.to_status, note: h.note, at: h.created_at })),
      billed: a.invoice_id !== null, paid: a.paid,
      invoice: invoice ? { number: invoice.number, totalKobo: invoice.total_kobo, outstandingKobo: invoice.outstanding_kobo } : null,
      mentors: mentors.map((m) => ({ id: m.id, name: m.full_name, focus: m.focus })),
      match: match ? { mentor: match.full_name, reason: match.reason, at: match.created_at } : null,
      next: a.can_decide ? next : [],
    };
  });
}

/** A short-lived link to an uploaded file, for reviewers only. Viewing is audited. */
export async function applicationFileUrl(actor: UserActor, id: string, fieldId: string, store: FileStore): Promise<string | null> {
  if (!UUID.test(id)) return null;
  const path = await withTx(actor, async (tx) => {
    const row = (await tx.query<{ value: string | null; unit: string }>(
      `select (select x ->> 'value' from jsonb_array_elements(a.answers) x where x ->> 'id' = $2 and x ->> 'kind' = 'file') as value, a.business_unit_id as unit
       from ops.applications a where a.id = $1 and ops.can_see_herhaven(a.business_unit_id)`, [id, fieldId])).rows[0];
    if (!row?.value) return null;
    await tx.query("select audit.fn_log('application.file_viewed', 'application', $1, $2, jsonb_build_object('field', $3::text))", [id, row.unit, fieldId]);
    return row.value;
  });
  return path ? store.signedUrl(path, 300) : null;
}

const DECISION_EMAIL: Partial<Record<ApplicationStatus, (what: string, pay: string | null) => { subject: string; body: string }>> = {
  accepted: (what, pay) => ({
    subject: "You are accepted",
    body: pay
      ? `Good news: you are accepted to ${what}.\n\nYour place is confirmed once the fee is paid. Pay by bank transfer and upload your receipt here:\n${pay}\n\nThe link works for 7 days.`
      : `Good news: you are accepted to ${what}. We will send joining details before the start.`,
  }),
  waitlisted: (what) => ({ subject: "You are on the waitlist", body: `Thank you for applying to ${what}. All places are taken for now, so you are on the waitlist. We will email you if a place opens.` }),
  declined: (what) => ({ subject: "An update on your application", body: `Thank you for applying to ${what}. We are not able to offer you a place this time. Future cohorts are listed on our HerHaven page.` }),
};

/** HHV-003 decisions. Accepting a paid place bills it as a separate system step (HHV-004), then emails the pay link. */
export async function decideApplication(actor: UserActor, id: string, to: ApplicationStatus, note: string | null, deps: Omit<HerHavenDeps, "store">): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_application_transition($1, $2, $3)", [id, to, note]));
  if (to === "accepted" || to === "waitlisted" || to === "declined") {
    const sent = await withTx(SERVICE, async (tx) => {
      const pay = to === "accepted" ? await billAndLink(tx, id) : null;
      const a = (await tx.query<{ email: string; reference: string; title: string; cohort: string; starts_on: Date | string; unit: string }>(
        `select a.email, a.reference, p.title, c.name as cohort, c.starts_on, u.name as unit from ops.applications a join ops.programmes p on p.id = a.programme_id
         join ops.cohorts c on c.id = a.cohort_id join core.business_units u on u.id = a.business_unit_id where a.id = $1`, [id])).rows[0]!;
      return { a, pay };
    });
    const what = `${sent.a.title}, ${sent.a.cohort} (starts ${formatDay(dateOnly(sent.a.starts_on))})`;
    const mail = DECISION_EMAIL[to]!(what, sent.pay ? `${deps.origin}${sent.pay}` : null);
    await deps.sendEmail({ to: sent.a.email, subject: `${mail.subject}: ${sent.a.reference}`, text: `${mail.body}\n\nReference: ${sent.a.reference}\n${sent.a.unit}, ThelmaSays` })
      .catch((e) => console.error("decision email failed", (e as { code?: string }).code ?? "unknown"));
  }
  if (to === "withdrawn") await withTx(SERVICE, (tx) => tx.query("select ops.fn_void_withdrawn_invoices()"));
}

async function billAndLink(tx: Tx, applicationId: string): Promise<string | null> {
  const invoice = (await tx.query<{ id: string | null }>("select ops.fn_bill_application($1) as id", [applicationId])).rows[0]?.id;
  if (!invoice) return null;
  const { token, hash } = newGuestToken();
  await tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [invoice, hash]);
  const n = (await tx.query<{ number: string }>("select number from fin.invoices where id = $1", [invoice])).rows[0]!.number;
  return guestInvoicePath(n, token);
}

/** Cron: bill accepted places that missed their billing step, and void invoices for withdrawn places. */
export async function sweepHerHaven(deps: Omit<HerHavenDeps, "store">): Promise<{ billed: number; voided: number }> {
  const ids = await withTx(SERVICE, async (tx) => (await tx.query<{ id: string }>("select ops.fn_unbilled_applications() as id")).rows.map((r) => r.id));
  let billed = 0;
  for (const id of ids) {
    const r = await withTx(SERVICE, async (tx) => {
      const pay = await billAndLink(tx, id);
      const email = (await tx.query<{ email: string; reference: string }>("select email, reference from ops.applications where id = $1", [id])).rows[0]!;
      return { pay, email };
    });
    if (r.pay) {
      billed++;
      await deps.sendEmail({ to: r.email.email, subject: `Your HerHaven place: ${r.email.reference}`, text: `Your place is confirmed once the fee is paid. Pay here:\n${deps.origin}${r.pay}\n\nReference: ${r.email.reference}` }).catch(() => {});
    }
  }
  const voided = await withTx(SERVICE, async (tx) => (await tx.query<{ n: number }>("select ops.fn_void_withdrawn_invoices() as n")).rows[0]!.n);
  return { billed, voided };
}

export async function withdrawMyApplication(actor: UserActor, reference: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_withdraw_my_application($1)", [reference]));
  await withTx(SERVICE, (tx) => tx.query("select ops.fn_void_withdrawn_invoices()"));
}

// ---------------------------------------------------------------- staff: programmes, forms, mentors

export type HerHavenProgramme = {
  id: string; slug: string; title: string; summary: string; kind: HerHavenKind; status: string; form: FormField[];
  cohorts: { id: string; name: string; startsOn: string; status: string; capacity: number; accepted: number; pending: number; feeKobo: string }[];
};

export async function getHerHavenSetup(actor: UserActor): Promise<{ unitId: string | null; canManage: boolean; programmes: HerHavenProgramme[]; mentors: { id: string; name: string; focus: string; active: boolean }[] }> {
  return withTx(actor, async (tx) => {
    const unit = (await tx.query<{ id: string; can: boolean }>("select id, ops.can_see_herhaven(id) as can from core.business_units where slug = 'herhaven'")).rows[0];
    const programmes = (await tx.query<{ id: string; slug: string; title: string; summary: string; kind: HerHavenKind; status: string; application_form: FormField[] }>(
      "select id, slug, title, summary, kind, status::text, application_form from ops.programmes where kind <> 'training' order by status = 'archived', title")).rows;
    const cohorts = (await tx.query<{ id: string; programme_id: string; name: string; starts_on: Date | string; status: string; capacity: number; accepted: number; pending: number; fee_kobo: string }>(
      `select c.id, c.programme_id, c.name, c.starts_on, c.status::text, c.capacity, ops.accepted_count(c.id) as accepted,
              (select count(*)::int from ops.applications a where a.cohort_id = c.id and a.status in ('submitted', 'under_review')) as pending, c.fee_kobo
       from ops.cohorts c join ops.programmes p on p.id = c.programme_id where p.kind <> 'training' order by c.starts_on`)).rows;
    const mentors = unit?.can
      ? (await tx.query<{ id: string; full_name: string; focus: string; active: boolean }>("select id, full_name, focus, active from ops.mentors where business_unit_id = $1 order by active desc, full_name", [unit.id])).rows
      : [];
    return {
      unitId: unit?.id ?? null,
      canManage: Boolean(unit?.can),
      programmes: programmes.map((p) => ({
        id: p.id, slug: p.slug, title: p.title, summary: p.summary, kind: p.kind, status: p.status, form: p.application_form,
        cohorts: cohorts.filter((c) => c.programme_id === p.id).map((c) => ({
          id: c.id, name: c.name, startsOn: dateOnly(c.starts_on), status: c.status, capacity: c.capacity, accepted: c.accepted, pending: c.pending, feeKobo: String(c.fee_kobo),
        })),
      })),
      mentors: mentors.map((m) => ({ id: m.id, name: m.full_name, focus: m.focus, active: m.active })),
    };
  });
}

export async function setApplicationForm(actor: UserActor, programmeId: string, fields: FormField[]): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_set_application_form($1, $2::jsonb)", [programmeId, JSON.stringify(fields)]));
}

export async function saveMentor(actor: UserActor, m: { id: string | null; unitId: string; name: string; focus: string; active: boolean }): Promise<string> {
  return withTx(actor, async (tx) => (await tx.query<{ id: string }>("select ops.fn_save_mentor($1, $2, $3, $4, $5) as id", [m.id, m.unitId, m.name, m.focus, m.active])).rows[0]!.id);
}

export async function matchMentor(actor: UserActor, applicationId: string, mentorId: string, reason: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_match_mentor($1, $2, $3)", [applicationId, mentorId, reason]));
}
