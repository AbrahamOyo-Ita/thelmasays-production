import "server-only";
import type { UserActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx, type Actor } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import { guestInvoicePath, newGuestToken } from "@/lib/guest-token";
import { formatNaira } from "@/lib/money";
import { formatDate, formatTime } from "@/lib/time";

/**
 * TRN-001..003: programmes, cohorts, registration with a 30 minute seat hold, waitlist offers for 24 hours.
 * Paying goes through the D-034 pay link; the database confirms the seat when the invoice is paid in full.
 */

export type PublicCohort = {
  cohortId: string; programmeSlug: string; programmeTitle: string; programmeSummary: string; cohortName: string;
  startsOn: string; endsOn: string; schedule: string; location: string; feeKobo: string; currency: string; seatsLeft: number; closesAt: Date | null;
};
export type RegistrationStatus = "held" | "awaiting_review" | "confirmed" | "waitlisted" | "offered" | "expired" | "cancelled";
export type RegisterResult = { reference: string; status: RegistrationStatus; payPath: string | null; holdExpiresAt: Date | null; replay: boolean };
export type TrainingDeps = { sendEmail: SendEmail; origin: string };

const SERVICE: Actor = { kind: "service" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateOnly = (d: Date | string) => (typeof d === "string" ? d : d.toISOString().slice(0, 10));
/** Dates are calendar days; show them without a timezone shift. */
export const formatDay = (iso: string) => formatDate(new Date(`${iso}T12:00:00+01:00`));

export async function listPublicCohorts(): Promise<PublicCohort[]> {
  return withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{
      cohort_id: string; programme_slug: string; programme_title: string; programme_summary: string; cohort_name: string; starts_on: Date | string;
      ends_on: Date | string; schedule: string; location: string; fee_kobo: string; currency: string; seats_left: number; closes_at: Date | null;
    }>("select * from ops.fn_public_cohorts()");
    return rows.map((r) => ({
      cohortId: r.cohort_id, programmeSlug: r.programme_slug, programmeTitle: r.programme_title, programmeSummary: r.programme_summary,
      cohortName: r.cohort_name, startsOn: dateOnly(r.starts_on), endsOn: dateOnly(r.ends_on), schedule: r.schedule, location: r.location,
      feeKobo: String(r.fee_kobo), currency: r.currency, seatsLeft: r.seats_left, closesAt: r.closes_at,
    }));
  });
}

export type RegisterInput = { cohortId: string; fullName: string; email: string; phone: string | null; idempotencyKey: string };

/** Public form. Runs as the server; the fee comes from the cohort, never from the browser. */
export async function registerForCohort(input: RegisterInput, deps: TrainingDeps): Promise<RegisterResult> {
  if (!UUID.test(input.cohortId)) throw new DomainError("NOT_FOUND", "This cohort is not taking registrations.");
  const r = await withTx(SERVICE, async (tx) => {
    const { rows } = await tx.query<{ registration_id: string; reference: string; status: RegistrationStatus; invoice_id: string | null; hold_expires_at: Date | null; created: boolean }>(
      "select * from ops.fn_register_for_cohort($1, $2, $3, $4, $5)",
      [input.cohortId, input.fullName, input.email, input.phone, input.idempotencyKey],
    );
    const row = rows[0]!;
    let payPath: string | null = null;
    if (row.invoice_id && (row.status === "held" || row.status === "offered")) {
      payPath = await issueLink(tx, row.invoice_id);
    }
    const cohort = (await tx.query<{ name: string; title: string; starts_on: Date | string; unit: string }>(
      `select c.name, p.title, c.starts_on, u.name as unit from ops.cohorts c join ops.programmes p on p.id = c.programme_id
       join core.business_units u on u.id = c.business_unit_id where c.id = $1`, [input.cohortId])).rows[0]!;
    return { row, payPath, cohort };
  });
  // A replay keeps its seat but cannot re-show an old link (tokens are stored hashed): it gets a fresh one above.
  if (r.row.created) {
    await deps.sendEmail(registrationEmail(input.email, r.row.status, r.row.reference, r.cohort, r.payPath ? `${deps.origin}${r.payPath}` : null, r.row.hold_expires_at))
      .catch((e) => console.error("registration email failed", (e as { code?: string }).code ?? "unknown"));
  }
  return { reference: r.row.reference, status: r.row.status, payPath: r.payPath, holdExpiresAt: r.row.hold_expires_at, replay: !r.row.created };
}

async function issueLink(tx: import("@/lib/db/server").Tx, invoiceId: string): Promise<string> {
  const { token, hash } = newGuestToken();
  await tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [invoiceId, hash]);
  const n = (await tx.query<{ number: string }>("select number from fin.invoices where id = $1", [invoiceId])).rows[0]!.number;
  return guestInvoicePath(n, token);
}

export function registrationEmail(
  to: string, status: RegistrationStatus, reference: string, cohort: { name: string; title: string; starts_on: Date | string; unit: string },
  payLink: string | null, holdUntil: Date | null,
) {
  const what = `${cohort.title}, ${cohort.name} (starts ${formatDay(dateOnly(cohort.starts_on))})`;
  const subjects: Partial<Record<RegistrationStatus, string>> = {
    held: `Your seat is held: ${reference}`,
    offered: `A seat opened for you: ${reference}`,
    confirmed: `You are registered: ${reference}`,
    waitlisted: `You are on the waitlist: ${reference}`,
  };
  const bodies: Partial<Record<RegistrationStatus, string>> = {
    held: `We are holding your seat on ${what} until ${holdUntil ? formatTime(holdUntil) : "soon"}.\n\nPay by bank transfer and upload your receipt here:\n${payLink}\n\nOnce your receipt is uploaded the seat stays yours while we confirm the payment.`,
    offered: `A seat opened on ${what}. It is yours for 24 hours${holdUntil ? `, until ${formatDate(holdUntil)} at ${formatTime(holdUntil)}` : ""}.\n\nPay and upload your receipt here:\n${payLink}`,
    confirmed: `You are registered for ${what}. We will send joining details before the start.`,
    waitlisted: `${what} is full. You are on the waitlist and we will email you if a seat opens.`,
  };
  return { to, subject: subjects[status] ?? `Your registration: ${reference}`, text: `${bodies[status] ?? ""}\n\nReference: ${reference}\n${cohort.unit}, ThelmaSays` };
}

/** Pay page: what this invoice is holding, after the token was checked by getGuestInvoice. */
export async function registrationForInvoice(invoiceId: string) {
  const row = await withTx(SERVICE, async (tx) =>
    (await tx.query<{ reference: string; status: RegistrationStatus; hold_expires_at: Date | null; cohort_name: string; programme_title: string; starts_on: Date | string }>(
      "select * from ops.fn_registration_for_invoice($1)", [invoiceId])).rows[0],
  );
  return row ? { reference: row.reference, status: row.status, holdExpiresAt: row.hold_expires_at, cohortName: row.cohort_name, programmeTitle: row.programme_title, startsOn: dateOnly(row.starts_on) } : null;
}

/** Cron: expire holds, offer freed seats to the waitlist and email each offer a fresh pay link. */
export async function sweepRegistrations(deps: TrainingDeps): Promise<{ expired: number; offered: number; confirmed: number }> {
  const out = { expired: 0, offered: 0, confirmed: 0 };
  const results = await withTx(SERVICE, async (tx) => {
    const { rows } = await tx.query<{ registration_id: string; outcome: "expired" | "offered" | "confirmed" }>("select * from ops.fn_sweep_registrations()");
    const mails: ReturnType<typeof registrationEmail>[] = [];
    for (const r of rows) {
      out[r.outcome]++;
      if (r.outcome === "expired") continue;
      const d = (await tx.query<{ email: string | null; reference: string; invoice_id: string | null; hold_expires_at: Date | null; name: string; title: string; starts_on: Date | string; unit: string }>(
        `select cu.email, r.reference, r.invoice_id, r.hold_expires_at, c.name, p.title, c.starts_on, u.name as unit
         from ops.registrations r join crm.customers cu on cu.id = r.customer_id join ops.cohorts c on c.id = r.cohort_id
         join ops.programmes p on p.id = c.programme_id join core.business_units u on u.id = r.business_unit_id where r.id = $1`, [r.registration_id])).rows[0];
      if (!d?.email) continue;
      const link = d.invoice_id ? `${deps.origin}${await issueLink(tx, d.invoice_id)}` : null;
      mails.push(registrationEmail(d.email, r.outcome, d.reference, d, link, d.hold_expires_at));
    }
    return mails;
  });
  for (const m of results) await deps.sendEmail(m).catch(() => {});
  return out;
}

// ---------------------------------------------------------------- admin

export type CohortRow = {
  id: string; name: string; startsOn: string; endsOn: string; schedule: string; location: string; capacity: number; feeKobo: string;
  status: string; taken: number; confirmed: number; waitlisted: number; closesAt: Date | null;
};
export type ProgrammeRow = { id: string; unitId: string; unitName: string; slug: string; title: string; summary: string; status: string; cohorts: CohortRow[] };

export async function listProgrammes(actor: UserActor): Promise<{ programmes: ProgrammeRow[]; units: { id: string; name: string }[] }> {
  return withTx(actor, async (tx) => {
    const programmes = (await tx.query<{ id: string; business_unit_id: string; unit_name: string; slug: string; title: string; summary: string; status: string }>(
      `select p.id, p.business_unit_id, u.name as unit_name, p.slug, p.title, p.summary, p.status::text
       from ops.programmes p join core.business_units u on u.id = p.business_unit_id where p.kind = 'training' order by p.status = 'archived', p.title`)).rows;
    const cohorts = (await tx.query<{ id: string; programme_id: string; name: string; starts_on: Date | string; ends_on: Date | string; schedule: string; location: string;
      capacity: number; fee_kobo: string; status: string; taken: number; confirmed: number; waitlisted: number; registration_closes_at: Date | null }>(
      `select c.id, c.programme_id, c.name, c.starts_on, c.ends_on, c.schedule, c.location, c.capacity, c.fee_kobo, c.status::text,
              ops.seats_taken(c.id) as taken,
              (select count(*)::int from ops.registrations r where r.cohort_id = c.id and r.status = 'confirmed') as confirmed,
              (select count(*)::int from ops.registrations r where r.cohort_id = c.id and r.status = 'waitlisted') as waitlisted,
              c.registration_closes_at
       from ops.cohorts c order by c.starts_on desc`)).rows;
    const units = (await tx.query<{ id: string; name: string }>("select id, name from core.business_units where id in (select core.auth_units_with('training.manage')) order by name")).rows;
    return {
      units,
      programmes: programmes.map((p) => ({
        id: p.id, unitId: p.business_unit_id, unitName: p.unit_name, slug: p.slug, title: p.title, summary: p.summary, status: p.status,
        cohorts: cohorts.filter((c) => c.programme_id === p.id).map((c) => ({
          id: c.id, name: c.name, startsOn: dateOnly(c.starts_on), endsOn: dateOnly(c.ends_on), schedule: c.schedule, location: c.location,
          capacity: c.capacity, feeKobo: String(c.fee_kobo), status: c.status, taken: c.taken, confirmed: c.confirmed, waitlisted: c.waitlisted,
          closesAt: c.registration_closes_at,
        })),
      })),
    };
  });
}

export type RegistrationRow = { id: string; reference: string; status: RegistrationStatus; name: string | null; email: string | null; phone: string | null; createdAt: Date; holdExpiresAt: Date | null; paymentStatus: string | null };

export async function getCohort(actor: UserActor, id: string) {
  if (!UUID.test(id)) return null;
  return withTx(actor, async (tx) => {
    const c = (await tx.query<{ id: string; programme_id: string; title: string; name: string; starts_on: Date | string; ends_on: Date | string; schedule: string; location: string;
      capacity: number; fee_kobo: string; status: string; taken: number; unit_name: string; registration_closes_at: Date | null; can_manage: boolean }>(
      `select c.id, c.programme_id, p.title, c.name, c.starts_on, c.ends_on, c.schedule, c.location, c.capacity, c.fee_kobo, c.status::text,
              ops.seats_taken(c.id) as taken, u.name as unit_name, c.registration_closes_at, core.auth_has_permission('training.manage', c.business_unit_id) as can_manage
       from ops.cohorts c join ops.programmes p on p.id = c.programme_id join core.business_units u on u.id = c.business_unit_id where c.id = $1`, [id])).rows[0];
    if (!c) return null;
    const regs = (await tx.query<{ id: string; reference: string; status: RegistrationStatus; full_name: string | null; email: string | null; phone_e164: string | null;
      created_at: Date; hold_expires_at: Date | null; payment_status: string | null }>(
      `select r.id, r.reference, r.status, cu.full_name, cu.email, cu.phone_e164, r.created_at, r.hold_expires_at, b.payment_status::text
       from ops.registrations r left join crm.customers cu on cu.id = r.customer_id left join fin.invoice_balance b on b.invoice_id = r.invoice_id
       where r.cohort_id = $1 order by r.status = 'cancelled', r.status = 'expired', r.created_at`, [id])).rows;
    return {
      id: c.id, programmeId: c.programme_id, programmeTitle: c.title, name: c.name, startsOn: dateOnly(c.starts_on), endsOn: dateOnly(c.ends_on),
      schedule: c.schedule, location: c.location, capacity: c.capacity, feeKobo: String(c.fee_kobo), status: c.status, taken: c.taken,
      unitName: c.unit_name, closesAt: c.registration_closes_at, canManage: c.can_manage,
      registrations: regs.map((r): RegistrationRow => ({
        id: r.id, reference: r.reference, status: r.status, name: r.full_name, email: r.email, phone: r.phone_e164, createdAt: r.created_at,
        holdExpiresAt: r.hold_expires_at, paymentStatus: r.payment_status,
      })),
    };
  });
}

export async function saveProgramme(actor: UserActor, p: { id: string | null; unitId: string; slug: string; title: string; summary: string; kind?: string }): Promise<string> {
  return withTx(actor, async (tx) =>
    (await tx.query<{ id: string }>("select ops.fn_save_programme($1, $2, $3, $4, $5, coalesce($6, 'training')::ops.programme_kind) as id",
      [p.id, p.unitId, p.slug, p.title, p.summary, p.kind ?? null])).rows[0]!.id,
  );
}

export async function saveCohort(actor: UserActor, c: {
  id: string | null; programmeId: string; name: string; startsOn: string; endsOn: string; schedule: string; location: string;
  capacity: number; feeKobo: bigint; closesAt: string | null;
}): Promise<string> {
  return withTx(actor, async (tx) =>
    (await tx.query<{ id: string }>("select ops.fn_save_cohort($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as id",
      [c.id, c.programmeId, c.name, c.startsOn, c.endsOn, c.schedule, c.location, c.capacity, c.feeKobo.toString(), c.closesAt])).rows[0]!.id,
  );
}

export async function transitionProgramme(actor: UserActor, id: string, to: "draft" | "published" | "archived"): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_programme_transition($1, $2)", [id, to]));
}

export async function transitionCohort(actor: UserActor, id: string, to: "open" | "closed" | "running" | "completed" | "cancelled"): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_cohort_transition($1, $2)", [id, to]));
}

export async function cancelRegistration(actor: UserActor, id: string, reason: string): Promise<void> {
  await withTx(actor, (tx) => tx.query("select ops.fn_cancel_registration($1, $2)", [id, reason]));
}

export const feeLabel = (kobo: string) => (kobo === "0" ? "Free" : formatNaira(BigInt(kobo)));
