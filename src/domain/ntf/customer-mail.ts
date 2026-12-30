import "server-only";
import { withTx, type Tx } from "@/lib/db/server";
import type { EmailMessage, SendEmail } from "@/lib/email";
import { guestInvoicePath, guestStatusPath, newGuestToken } from "@/lib/guest-token";
import { formatNaira } from "@/lib/money";
import { formatDate } from "@/lib/time";
import {
  applicationStage, bookingCancelled, bookingConfirmed, bookingReminder, bookingRescheduled, certificateIssued, depositDue,
  chatReply, employerDecision, eventReminder, invoiceIssued, quoteSent, refundUpdate, serviceCompleted, type BookingKind, type StageMail,
} from "./emails";

/**
 * D-077, PRD section 15 "Customer messages by channel". Committed domain events become customer emails, and time-based
 * reminders are found by query. Every send is claimed first in ntf.customer_emails under a unique key, so overlapping
 * cron runs never send the same email twice, and a failed send is retried up to 3 times. Events carry IDs only (rule 5):
 * names, addresses and amounts are read here, at send time, and never stored in the log.
 */

export type CustomerMailDeps = { sendEmail: SendEmail; origin: string };
export type CustomerMailResult = { sent: number; skipped: number; failed: number };

const SERVICE = { kind: "service" } as const;

export const CUSTOMER_EMAIL_EVENTS = [
  "quote.sent",
  "booking.awaiting_payment", "booking.confirmed", "booking.rescheduled", "booking.cancelled", "booking.completed",
  "refund.approved", "refund.succeeded",
  "training.certificate.issued",
  "recruitment.application.shortlisted", "recruitment.application.interview", "recruitment.application.offer",
  "recruitment.application.placed", "recruitment.application.rejected",
  "recruitment.employer.verified", "recruitment.employer.rejected",
  "production.milestone_invoiced",
  "chat.reply.sent",
] as const;

type DomainEvent = { id: string; type: string; aggregate_id: string; payload: Record<string, unknown> };
type Job = { key: string; template: string; eventId: string | null; recordType: string; recordId: string; build: (tx: Tx) => Promise<EmailMessage | null> };

export async function runCustomerMail(deps: CustomerMailDeps, opts: { limit?: number } = {}): Promise<CustomerMailResult> {
  const result: CustomerMailResult = { sent: 0, skipped: 0, failed: 0 };
  const limit = opts.limit ?? 40;
  const jobs = [...(await eventJobs(deps, limit)), ...(await reminderJobs(deps, limit))].slice(0, limit);
  for (const job of jobs) {
    // One job that cannot even be claimed must not stop the rest of the run.
    const claim = await withTx(SERVICE, async (tx) =>
      (await tx.query<{ id: string | null }>("select ntf.fn_claim_customer_email($1, $2, $3, $4, $5) as id",
        [job.key, job.template, job.eventId, job.recordType, job.recordId])).rows[0]?.id ?? null,
    ).catch(() => (result.failed++, null));
    if (!claim) continue;
    let mail: EmailMessage | null = null;
    try {
      mail = await withTx(SERVICE, job.build);
      const providerId = mail ? await deps.sendEmail(mail) : null;
      await finish(claim, mail ? "sent" : "skipped", null, typeof providerId === "string" ? providerId : null);
      result[mail ? "sent" : "skipped"]++;
    } catch (e) {
      result.failed++;
      await finish(claim, "failed", errorCode(e)).catch(() => {});
    }
  }
  return result;
}

const finish = (id: string, status: "sent" | "failed" | "skipped", error: string | null = null, providerId: string | null = null) =>
  withTx(SERVICE, (tx) => tx.query("select ntf.fn_finish_customer_email($1, $2, $3, $4)", [id, status, error, providerId]));

/** A short, non-identifying code for the log: never the provider's message, which can echo the address. */
function errorCode(e: unknown): string {
  const code = (e as { code?: unknown })?.code;
  return typeof code === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(code) ? code : "SEND_FAILED";
}

// ---------------------------------------------------------------- events

async function eventJobs(deps: CustomerMailDeps, limit: number): Promise<Job[]> {
  const events = await withTx(SERVICE, async (tx) =>
    (await tx.query<DomainEvent>(
      `select e.id, e.type, e.aggregate_id, e.payload from core.domain_events e
       where e.type = any($1) and e.occurred_at > now() - interval '48 hours'
         -- D-078: give a visitor still on the chat a minute to see the reply before emailing them.
         and (e.type <> 'chat.reply.sent' or e.occurred_at < now() - interval '1 minute')
         and not exists (select 1 from ntf.customer_emails m where m.dedupe_key = 'event:' || e.id::text
           and (m.status in ('sent', 'skipped') or m.attempts >= 3 or m.attempted_at > now() - interval '10 minutes'))
       order by e.occurred_at limit $2`,
      [CUSTOMER_EMAIL_EVENTS as unknown as string[], limit],
    )).rows,
  );
  return events.flatMap((e) => {
    const build = builderFor(e, deps);
    return build ? [{ key: `event:${e.id}`, template: build.template, eventId: e.id, recordType: build.recordType, recordId: e.aggregate_id, build: build.run }] : [];
  });
}

type Builder = { template: string; recordType: string; run: (tx: Tx) => Promise<EmailMessage | null> };

function builderFor(e: DomainEvent, d: CustomerMailDeps): Builder | null {
  const id = e.aggregate_id;
  switch (e.type) {
    case "quote.sent": return { template: "quote_sent", recordType: "quote", run: (tx) => quoteMail(tx, id, d) };
    case "booking.awaiting_payment": return { template: "deposit_due", recordType: "booking", run: (tx) => depositMail(tx, id, d) };
    case "booking.confirmed": return { template: "booking_confirmed", recordType: "booking", run: (tx) => bookingMail(tx, id, d, "confirmed") };
    case "booking.rescheduled": return { template: "booking_rescheduled", recordType: "booking", run: (tx) => bookingMail(tx, id, d, "rescheduled") };
    case "booking.cancelled": return { template: "booking_cancelled", recordType: "booking", run: (tx) => bookingMail(tx, id, d, "cancelled") };
    case "booking.completed": return { template: "service_completed", recordType: "booking", run: (tx) => bookingMail(tx, id, d, "completed") };
    case "refund.approved":
    case "refund.succeeded": {
      const stage = e.type === "refund.approved" ? "approved" : "succeeded";
      return { template: `refund_${stage}`, recordType: "refund", run: (tx) => refundMail(tx, id, stage, d) };
    }
    case "training.certificate.issued": return { template: "certificate_issued", recordType: "certificate", run: (tx) => certificateMail(tx, id, d) };
    case "recruitment.employer.verified":
    case "recruitment.employer.rejected": {
      const verified = e.type.endsWith("verified");
      return { template: verified ? "employer_verified" : "employer_rejected", recordType: "employer", run: (tx) => employerMail(tx, id, verified, d) };
    }
    case "chat.reply.sent": {
      const messageId = typeof e.payload.message_id === "string" ? e.payload.message_id : null;
      return messageId ? { template: "chat_reply", recordType: "conversation", run: (tx) => chatReplyMail(tx, id, messageId, d) } : null;
    }
    case "production.milestone_invoiced": {
      const milestone = typeof e.payload.milestone_id === "string" ? e.payload.milestone_id : null;
      return milestone ? { template: "milestone_invoice", recordType: "production_project", run: (tx) => milestoneMail(tx, milestone, d) } : null;
    }
  }
  if (e.type.startsWith("recruitment.application.")) {
    const stage = e.type.slice("recruitment.application.".length) as StageMail;
    return { template: `application_${stage}`, recordType: "job_application", run: (tx) => applicationMail(tx, id, stage, d) };
  }
  return null;
}

/** A fresh private status link (the original is only in the first email, and only its hash is stored). */
async function statusLink(tx: Tx, enquiryId: string | null, reference: string | null, origin: string): Promise<string> {
  if (!enquiryId || !reference) return `${origin}/account`;
  const { token, hash } = newGuestToken();
  await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [enquiryId, hash]);
  return `${origin}${guestStatusPath(reference, token)}`;
}

async function invoiceLink(tx: Tx, invoiceId: string, number: string, origin: string): Promise<string> {
  const { token, hash } = newGuestToken();
  await tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [invoiceId, hash]);
  return `${origin}${guestInvoicePath(number, token)}`;
}

async function quoteMail(tx: Tx, quoteId: string, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const q = (await tx.query<{ email: string | null; name: string; unit: string; reference: string; enquiry_id: string; version: number; status: string;
    total_kobo: string; deposit_kobo: string | null; expires_at: Date | null; terms: string | null }>(
    `select c.email, c.full_name as name, u.name as unit, en.reference, en.id as enquiry_id, q.version, q.status::text as status,
       q.total_kobo::text, q.deposit_kobo::text, q.expires_at, nullif(btrim(q.terms), '') as terms
     from ops.quotes q join crm.enquiries en on en.id = q.enquiry_id join crm.customers c on c.id = en.customer_id
     join core.business_units u on u.id = en.business_unit_id where q.id = $1`, [quoteId])).rows[0];
  // A quote replaced or withdrawn before the run is not worth an email: the newer version sends its own.
  if (!q?.email || !["sent", "viewed"].includes(q.status)) return null;
  const lines = (await tx.query<{ label: string; quantity: number; unit_price_kobo: string; amount_kobo: string }>(
    "select label, quantity, unit_price_kobo::text, amount_kobo::text from ops.quote_lines where quote_id = $1 order by created_at, id", [quoteId])).rows;
  return quoteSent({
    to: q.email, name: q.name, unit: q.unit, reference: q.reference, version: q.version,
    lines: lines.map((l) => ({ label: l.label, detail: l.quantity > 1 ? `${l.quantity} × ${formatNaira(BigInt(l.unit_price_kobo))}` : undefined, amount: formatNaira(BigInt(l.amount_kobo)) })),
    total: formatNaira(BigInt(q.total_kobo)), deposit: q.deposit_kobo && BigInt(q.deposit_kobo) > 0n ? formatNaira(BigInt(q.deposit_kobo)) : null,
    expiresAt: q.expires_at, terms: q.terms, statusUrl: await statusLink(tx, q.enquiry_id, q.reference, d.origin),
  });
}

type BookingRow = {
  email: string | null; name: string; unit: string; kind: BookingKind; status: string; reference: string; enquiry_id: string | null; enquiry_reference: string | null;
  starts_at: Date | null; deposit_invoice_id: string | null; invoice_number: string | null; deposit_kobo: string | null; invoice_kobo: string | null;
  meeting_link: string | null; place: string | null;
};

const BOOKING_SQL = `
  select c.email, c.full_name as name, u.name as unit, b.kind::text as kind, b.status::text as status, b.reference,
    b.enquiry_id, en.reference as enquiry_reference, b.scheduled_start_at as starts_at,
    b.deposit_invoice_id, i.number as invoice_number, b.deposit_kobo::text, i.amount_kobo::text as invoice_kobo,
    cd.meeting_link,
    case b.kind
      when 'cleaning' then nullif(concat_ws(', ', nullif(en.details->>'address', ''), nullif(en.details->>'area', '')), '')
      when 'engagement' then nullif(concat_ws(', ', nullif(er.venue, ''), nullif(er.city, '')), '')
    end as place
  from ops.bookings b join crm.customers c on c.id = b.customer_id join core.business_units u on u.id = b.business_unit_id
  left join crm.enquiries en on en.id = b.enquiry_id
  left join fin.invoices i on i.id = b.deposit_invoice_id
  left join ops.coaching_booking_details cd on cd.booking_id = b.id
  left join ops.engagement_requests er on er.enquiry_id = b.enquiry_id`;

async function bookingRow(tx: Tx, bookingId: string): Promise<BookingRow | null> {
  return (await tx.query<BookingRow>(`${BOOKING_SQL} where b.id = $1`, [bookingId])).rows[0] ?? null;
}

async function depositMail(tx: Tx, bookingId: string, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const b = await bookingRow(tx, bookingId);
  // Paid already (card checkout straight after accepting) or no invoice yet: nothing to ask for.
  if (!b?.email || b.status !== "awaiting_payment" || !b.deposit_invoice_id || !b.invoice_number) return null;
  const kobo = BigInt(b.deposit_kobo ?? b.invoice_kobo ?? "0");
  if (kobo <= 0n) return null;
  return depositDue({ to: b.email, name: b.name, unit: b.unit, reference: b.reference, deposit: formatNaira(kobo), invoiceNumber: b.invoice_number,
    payUrl: await invoiceLink(tx, b.deposit_invoice_id, b.invoice_number, d.origin) });
}

async function bookingMail(tx: Tx, bookingId: string, d: CustomerMailDeps, what: "confirmed" | "rescheduled" | "cancelled" | "completed"): Promise<EmailMessage | null> {
  const b = await bookingRow(tx, bookingId);
  if (!b?.email) return null;
  const statusUrl = await statusLink(tx, b.enquiry_id, b.enquiry_reference, d.origin);
  const base = { to: b.email, name: b.name, unit: b.unit, kind: b.kind, reference: b.reference, statusUrl };
  switch (what) {
    case "confirmed":
      return bookingConfirmed({ ...base, startsAt: b.starts_at, place: b.place, meetingUrl: b.meeting_link });
    case "rescheduled":
      return b.starts_at && !["cancelled", "completed"].includes(b.status) ? bookingRescheduled({ ...base, startsAt: b.starts_at }) : null;
    case "cancelled":
      return bookingCancelled({ ...base, startsAt: b.starts_at });
    case "completed":
      // The review form lives on the private status page; a booking without one has nowhere to rate.
      return b.enquiry_id ? serviceCompleted({ ...base, reviewUrl: `${statusUrl}#review` }) : null;
  }
}

async function refundMail(tx: Tx, refundId: string, stage: "approved" | "succeeded", d: CustomerMailDeps): Promise<EmailMessage | null> {
  const r = (await tx.query<{ email: string | null; name: string; unit: string; amount_kobo: string; invoice_id: string; number: string }>(
    `select c.email, c.full_name as name, u.name as unit, r.amount_kobo::text, i.id as invoice_id, i.number
     from fin.refunds r join fin.invoices i on i.id = r.invoice_id join crm.customers c on c.id = i.customer_id
     join core.business_units u on u.id = r.business_unit_id where r.id = $1`, [refundId])).rows[0];
  if (!r?.email) return null;
  return refundUpdate({ to: r.email, name: r.name, unit: r.unit, amount: formatNaira(BigInt(r.amount_kobo)), invoiceNumber: r.number, stage,
    invoiceUrl: await invoiceLink(tx, r.invoice_id, r.number, d.origin) });
}

async function certificateMail(tx: Tx, certificateId: string, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const c = (await tx.query<{ email: string | null; holder_name: string; programme_title: string; number: string; unit: string; status: string }>(
    `select cu.email, k.holder_name, k.programme_title, k.number, u.name as unit, k.status::text as status
     from ops.certificates k join ops.registrations r on r.id = k.registration_id join crm.customers cu on cu.id = r.customer_id
     join core.business_units u on u.id = k.business_unit_id where k.id = $1`, [certificateId])).rows[0];
  if (!c?.email || c.status !== "valid") return null;
  return certificateIssued({ to: c.email, name: c.holder_name, unit: c.unit, programme: c.programme_title, number: c.number,
    verifyUrl: `${d.origin}/verify/${encodeURIComponent(c.number)}`, accountUrl: `${d.origin}/account` });
}

/** Skipped when the visitor already read the reply on the site, or left no email. A fresh private link opens the chat. */
async function chatReplyMail(tx: Tx, conversationId: string, messageId: string, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const c = (await tx.query<{ email: string | null; name: string; reference: string; seen: boolean; kind: string; body: string; author: string | null }>(
    `select cu.email, cu.full_name as name, c.reference, coalesce(c.visitor_read_at >= m.created_at, false) as seen, m.kind, m.body,
       nullif(split_part(coalesce(pr.full_name, ''), ' ', 1), '') as author
     from crm.conversations c join crm.customers cu on cu.id = c.customer_id join crm.messages m on m.id = $2 and m.conversation_id = c.id
     left join core.profiles pr on pr.id = m.sender_user_id where c.id = $1`, [conversationId, messageId])).rows[0];
  if (!c?.email || c.seen) return null;
  const { token, hash } = newGuestToken();
  await tx.query("select crm.fn_issue_conversation_token($1, $2)", [conversationId, hash]);
  const preview = c.kind === "text" ? (c.body.length > 280 ? `${c.body.slice(0, 277).trimEnd()}...` : c.body)
    : { image: "Sent you a photo.", document: "Sent you a document.", voice: "Sent you a voice note." }[c.kind] ?? "";
  return chatReply({ to: c.email, name: c.name, reference: c.reference, author: c.author ?? "The ThelmaSays team", preview,
    chatUrl: `${d.origin}/chat/open?t=${encodeURIComponent(token)}` });
}

async function applicationMail(tx: Tx, applicationId: string, stage: StageMail, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const a = (await tx.query<{ email: string; name: string; reference: string; role: string; stage: string; interview_at: Date | null }>(
    `select c.email, c.full_name as name, a.reference, v.title as role, a.stage::text as stage,
       (select i.starts_at from rec.interviews i where i.application_id = a.id and i.starts_at > now() order by i.starts_at limit 1) as interview_at
     from rec.applications a join rec.candidates c on c.id = a.candidate_id join rec.vacancies v on v.id = a.vacancy_id where a.id = $1`,
    [applicationId])).rows[0];
  // Moved on again before this run (for example shortlisted then straight to interview): only the current stage is worth telling.
  if (!a || a.stage !== stage) return null;
  return applicationStage({ to: a.email, name: a.name, reference: a.reference, role: a.role, stage, interviewAt: a.interview_at, accountUrl: `${d.origin}/account` });
}

async function employerMail(tx: Tx, employerId: string, verified: boolean, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const e = (await tx.query<{ email: string; contact_name: string; organisation: string; reference: string }>(
    "select email, contact_name, organisation, reference from rec.employers where id = $1", [employerId])).rows[0];
  if (!e) return null;
  return employerDecision({ to: e.email, name: e.contact_name, organisation: e.organisation, reference: e.reference, verified, accountUrl: `${d.origin}/account` });
}

async function milestoneMail(tx: Tx, milestoneId: string, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const m = (await tx.query<{ email: string | null; name: string; unit: string; milestone: string; project: string; amount_kobo: string; due: string; invoice_id: string; number: string; invoice_status: string }>(
    `select c.email, c.full_name as name, u.name as unit, m.name as milestone, p.reference as project, i.amount_kobo::text,
       m.due_date::text as due, i.id as invoice_id, i.number, i.status::text as invoice_status
     from ops.production_milestones m join ops.production_projects p on p.id = m.project_id join fin.invoices i on i.id = m.invoice_id
     join crm.customers c on c.id = p.customer_id join core.business_units u on u.id = p.business_unit_id where m.id = $1`, [milestoneId])).rows[0];
  if (!m?.email || m.invoice_status === "void") return null;
  const amount = formatNaira(BigInt(m.amount_kobo));
  return invoiceIssued({ to: m.email, name: m.name, unit: m.unit, invoiceNumber: m.number, amount, what: `${m.milestone} (${m.project})`,
    dueOn: formatDate(new Date(`${m.due}T12:00:00+01:00`)), payUrl: await invoiceLink(tx, m.invoice_id, m.number, d.origin) });
}

// ---------------------------------------------------------------- reminders

/**
 * PRD section 15: "reminder 24 h before". Bookings starting 20 to 24 hours from now get the day-before reminder; coaching
 * also gets one about an hour before; ticket holders hear the day before. The start time is part of the key, so a
 * booking moved to a new day is reminded again for the new time, and only once.
 */
async function reminderJobs(deps: CustomerMailDeps, limit: number): Promise<Job[]> {
  const due = await withTx(SERVICE, async (tx) => {
    const bookings = (await tx.query<{ id: string; kind: string; starts: string; hours: 24 | 1 }>(
      `select b.id, b.kind::text as kind, extract(epoch from b.scheduled_start_at)::bigint::text as starts, 24 as hours
         from ops.bookings b where b.status in ('confirmed', 'assigned')
         and b.scheduled_start_at between now() + interval '20 hours' and now() + interval '24 hours'
       union all
       select b.id, b.kind::text, extract(epoch from b.scheduled_start_at)::bigint::text, 1
         from ops.bookings b where b.kind = 'coaching' and b.status in ('confirmed', 'assigned')
         and b.scheduled_start_at between now() + interval '30 minutes' and now() + interval '70 minutes'
       limit $1`, [limit])).rows;
    const orders = (await tx.query<{ id: string }>(
      `select o.id from evt.orders o join evt.events e on e.id = o.event_id
       where o.status = 'confirmed' and e.starts_at between now() + interval '20 hours' and now() + interval '24 hours'
       limit $1`, [limit])).rows;
    return { bookings, orders };
  });
  return [
    ...due.bookings.map((b): Job => ({
      key: `reminder${b.hours}:booking:${b.id}:${b.starts}`, template: b.hours === 1 ? "booking_reminder_1h" : "booking_reminder_24h",
      eventId: null, recordType: "booking", recordId: b.id, build: (tx) => reminderMail(tx, b.id, b.hours, deps),
    })),
    ...due.orders.map((o): Job => ({
      key: `reminder24:order:${o.id}`, template: "event_reminder", eventId: null, recordType: "ticket_order", recordId: o.id,
      build: (tx) => eventReminderMail(tx, o.id, deps),
    })),
  ];
}

async function reminderMail(tx: Tx, bookingId: string, hours: 24 | 1, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const b = await bookingRow(tx, bookingId);
  if (!b?.email || !b.starts_at || !["confirmed", "assigned"].includes(b.status)) return null;
  return bookingReminder({ to: b.email, name: b.name, unit: b.unit, kind: b.kind, reference: b.reference, startsAt: b.starts_at, hoursBefore: hours,
    place: b.place, meetingUrl: b.meeting_link, statusUrl: await statusLink(tx, b.enquiry_id, b.enquiry_reference, d.origin) });
}

async function eventReminderMail(tx: Tx, orderId: string, d: CustomerMailDeps): Promise<EmailMessage | null> {
  const o = (await tx.query<{ email: string; name: string; host: string; event: string; starts_at: Date; place: string | null; tickets: number; status: string }>(
    `select o.email, c.full_name as name, u.name as host, e.name as event, e.starts_at, nullif(btrim(e.venue), '') as place,
       (select count(*)::int from evt.tickets t where t.order_id = o.id) as tickets, o.status::text as status
     from evt.orders o join evt.events e on e.id = o.event_id join crm.customers c on c.id = o.customer_id
     join core.business_units u on u.id = o.business_unit_id where o.id = $1`, [orderId])).rows[0];
  if (!o || o.status !== "confirmed" || o.tickets < 1) return null;
  return eventReminder({ to: o.email, name: o.name, host: o.host, event: o.event, startsAt: o.starts_at, place: o.place, tickets: o.tickets, accountUrl: `${d.origin}/account` });
}
