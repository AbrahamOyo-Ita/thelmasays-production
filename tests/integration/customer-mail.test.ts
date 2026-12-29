import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { FakeProvider } from "@/domain/fin/providers/fake";
import { settleByReference } from "@/domain/fin/payments";
import { runCustomerMail } from "@/domain/ntf/customer-mail";
import { startGuestCheckout } from "@/domain/ops/guest-payment";
import { withTx } from "@/lib/db/server";
import type { EmailMessage } from "@/lib/email";
import { newGuestToken } from "@/lib/guest-token";
import { adminDb, closeAdmin } from "./helpers";

afterAll(closeAdmin);

const origin = "https://staging.example.test";

function mailbox(fail = false) {
  const sent: EmailMessage[] = [];
  return {
    sent,
    deps: { origin, sendEmail: async (m: EmailMessage) => { if (fail) throw Object.assign(new Error("down"), { code: "SERVICE_UNAVAILABLE" }); sent.push(m); return `msg_${sent.length}`; } },
  };
}

/** D-077: committed events become customer emails, once each, with fresh private links and no personal data in the log. */
describe("customer mail dispatcher (D-077, PRD section 15)", () => {
  it("sends the quote, the deposit request, the confirmation and the day-before reminder, each exactly once", async () => {
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const { token, hash } = newGuestToken();
    const setup = await withTx({ kind: "service" }, async (tx) => {
      const e = (await tx.query<{ enquiry_id: string; reference: string }>(
        "select enquiry_id, reference from crm.fn_intake_enquiry('crystal-clean', 'office', 'web_form', 'Ada Mail', $1, '+2348031234567', $2::jsonb, '{}', $3)",
        [email, JSON.stringify({ preferredDate: "2027-01-20", area: "Calabar Municipal", address: "12 Example Street", landmark: "Market" }), randomUUID()],
      )).rows[0]!;
      await tx.query("select core.fn_issue_guest_token('enquiry', $1, $2)", [e.enquiry_id, hash]);
      const booking = (await tx.query<{ id: string }>("select ops.fn_create_booking($1, $2) as id", [e.enquiry_id, randomUUID()])).rows[0]!.id;
      const quote = (await tx.query<{ id: string }>("select ops.fn_create_quote($1, $2) as id", [e.enquiry_id, randomUUID()])).rows[0]!.id;
      await tx.query("select ops.fn_add_quote_line($1, 'service', 'Office clean', 1, 12000000)", [quote]);
      await tx.query("select ops.fn_set_booking_schedule($1, now() + interval '22 hours', now() + interval '25 hours')", [booking]);
      await tx.query("select ops.fn_quote_transition($1, 'sent')", [quote]);
      return { ...e, booking, quote };
    });

    const run = async () => {
      const box = mailbox();
      await runCustomerMail(box.deps, { limit: 2000 });
      return box.sent.filter((m) => m.to === email);
    };

    const first = await run();
    const quote = first.find((m) => m.subject === `Your quote is ready (${setup.reference})`);
    expect(quote).toBeDefined();
    expect(quote!.text).toContain("₦120,000");
    expect(quote!.text).toMatch(new RegExp(`${origin}/r/${setup.reference}\\?t=[\\w-]{43}`));
    expect(quote!.html).toContain("Review and accept my quote");
    expect(await run()).toEqual([]);

    const accepted = (await withTx({ kind: "anon" }, (tx) =>
      tx.query<{ deposit_invoice_id: string }>("select * from core.fn_accept_guest_quote($1, $2, $3)", [setup.reference, hash, randomUUID()]))).rows[0]!;
    const deposit = (await run()).find((m) => m.subject.startsWith("Pay your deposit to confirm ("));
    expect(deposit?.text).toContain("₦60,000");
    expect(deposit?.text).toMatch(new RegExp(`${origin}/pay/INV-\\d{4}-\\d{6}\\?t=[\\w-]{43}`));

    const provider = new FakeProvider();
    const checkout = await startGuestCheckout({ reference: setup.reference, token, invoiceId: accepted.deposit_invoice_id, idempotencyKey: randomUUID(), origin, provider });
    provider.pay(checkout.reference);
    await settleByReference(provider, checkout.reference);

    const later = await run();
    expect(later.some((m) => m.subject.startsWith("Confirmed: your clean on "))).toBe(true);
    const reminder = later.find((m) => m.subject.startsWith("Tomorrow: your clean at "));
    expect(reminder?.text).toContain("12 Example Street");
    expect(await run()).toEqual([]);

    const log = await adminDb().query<{ template: string; status: string; provider_id: string | null; row: string }>(
      "select template, status, provider_id, row_to_json(m)::text as row from ntf.customer_emails m where record_id = any($1)", [[setup.quote, setup.booking]]);
    expect(log.rows.map((r) => r.template).sort()).toEqual(["booking_confirmed", "booking_reminder_24h", "deposit_due", "quote_sent"]);
    expect(log.rows.every((r) => r.status === "sent" && r.provider_id?.startsWith("msg_"))).toBe(true);
    // Rule 5: the log holds IDs and template names only, never the address or the name.
    expect(log.rows.some((r) => r.row.includes(email) || r.row.includes("Ada"))).toBe(false);
  });

  it("records a failed send without throwing, waits 10 minutes, then retries it", async () => {
    const email = `${randomUUID().slice(0, 8)}@example.test`;
    const employer = (await adminDb().query<{ id: string; reference: string }>(
      `insert into rec.employers (reference, business_unit_id, organisation, contact_name, email, status)
       values ('EM-' || translate(upper(substr(md5(random()::text), 1, 5)), '01', '23'), (select id from core.business_units where slug = 'recruitment'), 'Mail Test Ltd', 'Bola Mail', $1, 'verified')
       returning id, reference`, [email])).rows[0]!;
    await adminDb().query(
      `insert into core.domain_events (type, aggregate_type, aggregate_id, business_unit_id, actor_type, payload)
       values ('recruitment.employer.verified', 'employer', $1, (select id from core.business_units where slug = 'recruitment'), 'system', jsonb_build_object('reference', $2::text))`,
      [employer.id, employer.reference]);
    const status = async () => (await adminDb().query<{ status: string; attempts: number; error_code: string | null }>(
      "select status, attempts, error_code from ntf.customer_emails where record_id = $1", [employer.id])).rows[0];

    await expect(runCustomerMail(mailbox(true).deps, { limit: 2000 })).resolves.toBeDefined();
    expect(await status()).toEqual({ status: "failed", attempts: 1, error_code: "SERVICE_UNAVAILABLE" });

    const soon = mailbox();
    await runCustomerMail(soon.deps, { limit: 2000 });
    expect(soon.sent.filter((m) => m.to === email)).toEqual([]);

    await adminDb().query("update ntf.customer_emails set attempted_at = now() - interval '11 minutes' where record_id = $1", [employer.id]);
    const retry = mailbox();
    await runCustomerMail(retry.deps, { limit: 2000 });
    expect(retry.sent.filter((m) => m.to === email).map((m) => m.subject)).toEqual(["You are verified: Mail Test Ltd"]);
    expect(await status()).toMatchObject({ status: "sent", attempts: 2 });
  });
});
