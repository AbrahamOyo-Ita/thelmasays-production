import "server-only";
import { randomUUID } from "node:crypto";
import type { UserActor } from "@/lib/auth/actor";
import { DomainError } from "@/lib/db/errors";
import { withTx } from "@/lib/db/server";
import type { SendEmail } from "@/lib/email";
import { paymentReceived, transferNeedsReview, transferReceiptReceived, transferRejected } from "@/domain/ntf/emails";
import { guestInvoicePath, hashGuestToken, newGuestToken } from "@/lib/guest-token";
import { formatNaira } from "@/lib/money";
import { checkReceipt } from "@/lib/receipt-file";
import type { FileStore } from "@/lib/storage";
import { formatDate } from "@/lib/time";

/**
 * FND-PAY-10 (D-034): pay by bank transfer. The customer uploads a receipt; it counts as money only after a person
 * with finance.offline.approve checks the bank and enters the amount that arrived. Emails go after the commit and
 * never decide the outcome.
 */

export type BankAccount = { bank: string; name: string; number: string };
export type GuestTransfer = { reference: string; status: "submitted" | "approved" | "rejected"; submittedAt: string; receivedKobo: string | null; note: string | null };
export type GuestInvoice = {
  invoiceId: string;
  number: string;
  unitName: string;
  description: string;
  currency: string;
  totalKobo: string;
  outstandingKobo: string;
  paymentStatus: string;
  invoiceStatus: string;
  accounts: BankAccount[];
  transfers: GuestTransfer[];
  linkExpiresAt: Date;
};

const NUMBER = /^INV-\d{4}-\d{6}$/i;

export async function getGuestInvoice(number: string, token: string | undefined): Promise<GuestInvoice | null> {
  const hash = hashGuestToken(token);
  if (!hash || !NUMBER.test(number)) return null;
  const row = await withTx({ kind: "anon" }, async (tx) => {
    const { rows } = await tx.query<{
      invoice_id: string; number: string; unit_name: string; description: string; currency: string; total_kobo: string;
      outstanding_kobo: string; payment_status: string; invoice_status: string; accounts: BankAccount[]; transfers: GuestTransfer[]; expires_at: Date;
    }>("select * from core.fn_guest_invoice($1, $2)", [number, hash]);
    return rows[0];
  });
  if (!row) return null;
  return {
    invoiceId: row.invoice_id, number: row.number, unitName: row.unit_name, description: row.description, currency: row.currency,
    totalKobo: String(row.total_kobo), outstandingKobo: String(row.outstanding_kobo), paymentStatus: row.payment_status,
    invoiceStatus: row.invoice_status, accounts: row.accounts, transfers: row.transfers, linkExpiresAt: row.expires_at,
  };
}

export type SubmitInput = {
  number: string;
  token: string;
  file: Uint8Array;
  claimedKobo: bigint | null;
  paidOn: string | null;
  payerName: string | null;
  idempotencyKey: string;
};

export type TransferDeps = { store: FileStore; sendEmail: SendEmail; origin: string };

export async function submitTransfer(input: SubmitInput, deps: TransferDeps): Promise<{ reference: string; replay: boolean }> {
  const invoice = await getGuestInvoice(input.number, input.token);
  if (!invoice) throw new DomainError("NOT_FOUND", "This payment link is not valid any more. Ask us for a new one.");
  const file = checkReceipt(input.file);
  if (!file.ok) throw new DomainError("VALIDATION_FAILED", file.message, { receipt: file.message });

  const path = `receipts/${invoice.invoiceId}/${randomUUID()}.${file.kind.ext}`;
  await deps.store.put(path, input.file, file.kind.type);
  const row = await withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ transfer_id: string; reference: string; created: boolean }>(
      "select * from fin.fn_submit_bank_transfer($1, $2, $3, $4, $5, $6, $7, $8)",
      [invoice.invoiceId, path, file.kind.type, input.file.byteLength, input.claimedKobo?.toString() ?? null, input.paidOn, input.payerName, input.idempotencyKey],
    );
    return rows[0]!;
  });
  if (row.created) {
    await notifyApprovers(row.transfer_id, deps).catch((e) => console.error("transfer notify failed", (e as Error).message));
    // D-077: the customer's own copy, with the link they used (it is theirs, so it is not re-issued).
    await (async () => {
      const c = await customerContact(row.transfer_id);
      if (!c.email) return;
      await deps.sendEmail(transferReceiptReceived({ to: c.email, name: c.name, unit: c.unit, invoiceNumber: c.number, reference: c.reference,
        amount: formatNaira(input.claimedKobo ?? BigInt(invoice.outstandingKobo)), invoiceUrl: `${deps.origin}${guestInvoicePath(input.number, input.token)}` }));
    })().catch((e) => console.error("transfer receipt email failed", (e as { code?: string }).code ?? "unknown"));
  }
  return { reference: row.reference, replay: !row.created };
}

async function notifyApprovers(transferId: string, deps: TransferDeps) {
  const info = await withTx({ kind: "service" }, async (tx) => {
    const t = await tx.query<{ reference: string; number: string; unit: string; unit_id: string; claimed: string | null; expected: string }>(
      `select t.reference, i.number, u.name as unit, u.id as unit_id, t.claimed_amount_kobo::text as claimed, t.expected_amount_kobo::text as expected
       from fin.bank_transfers t join fin.invoices i on i.id = t.invoice_id join core.business_units u on u.id = t.business_unit_id where t.id = $1`,
      [transferId],
    );
    const r = t.rows[0]!;
    const to = await tx.query<{ email: string }>("select email from fin.fn_transfer_approver_emails($1)", [r.unit_id]);
    return { ...r, to: to.rows.map((x) => x.email) };
  });
  const amount = formatNaira(BigInt(info.claimed ?? info.expected));
  for (const email of info.to) {
    await deps.sendEmail(transferNeedsReview({ to: email, unit: info.unit, invoiceNumber: info.number, amount, reference: info.reference,
      reviewUrl: `${deps.origin}/admin/finance/transfers/${transferId}` }));
  }
}

// ---------------------------------------------------------------- staff side

export type TransferRow = {
  id: string; reference: string; status: "submitted" | "approved" | "rejected"; number: string; unitName: string; customerName: string | null;
  expectedKobo: string; claimedKobo: string | null; receivedKobo: string | null; paidOn: string | null; payerName: string | null;
  createdAt: Date; decidedAt: Date | null; note: string | null;
};

const ROW_SQL = `select t.id, t.reference, t.status, i.number, u.name as unit_name,
    (select c.full_name from crm.customers c where c.id = t.customer_id) as customer_name,
    t.expected_amount_kobo::text as expected_kobo, t.claimed_amount_kobo::text as claimed_kobo, t.received_amount_kobo::text as received_kobo,
    to_char(t.paid_on, 'YYYY-MM-DD') as paid_on, t.payer_name, t.created_at, t.decided_at, t.decision_note as note
  from fin.bank_transfers t join fin.invoices i on i.id = t.invoice_id join core.business_units u on u.id = t.business_unit_id`;

type Raw = { id: string; reference: string; status: TransferRow["status"]; number: string; unit_name: string; customer_name: string | null; expected_kobo: string; claimed_kobo: string | null; received_kobo: string | null; paid_on: string | null; payer_name: string | null; created_at: Date; decided_at: Date | null; note: string | null };
const toRow = (r: Raw): TransferRow => ({
  id: r.id, reference: r.reference, status: r.status, number: r.number, unitName: r.unit_name, customerName: r.customer_name,
  expectedKobo: r.expected_kobo, claimedKobo: r.claimed_kobo, receivedKobo: r.received_kobo, paidOn: r.paid_on, payerName: r.payer_name,
  createdAt: r.created_at, decidedAt: r.decided_at, note: r.note,
});

export async function listTransfers(actor: UserActor): Promise<{ waiting: TransferRow[]; recent: TransferRow[] }> {
  return withTx(actor, async (tx) => {
    const waiting = await tx.query<Raw>(`${ROW_SQL} where t.status = 'submitted' order by t.created_at limit 100`);
    const recent = await tx.query<Raw>(`${ROW_SQL} where t.status <> 'submitted' order by t.decided_at desc limit 20`);
    return { waiting: waiting.rows.map(toRow), recent: recent.rows.map(toRow) };
  });
}

export async function getTransfer(actor: UserActor, id: string, store: FileStore | null) {
  const found = await withTx(actor, async (tx) => {
    const { rows } = await tx.query<Raw & { receipt_path: string; receipt_type: string; can_approve: boolean; outstanding_kobo: string }>(
      `${ROW_SQL.replace("from fin.bank_transfers t", `, t.receipt_path, t.receipt_type,
          core.auth_has_permission('finance.offline.approve', t.business_unit_id) as can_approve,
          (select b.outstanding_kobo from fin.invoice_balance b where b.invoice_id = t.invoice_id)::text as outstanding_kobo
        from fin.bank_transfers t`)} where t.id = $1`,
      [id],
    );
    // FND-AUD-01: opening a private file is audited (the signed link below lets the viewer see the receipt).
    if (rows[0] && store) {
      await tx.query("select audit.fn_log('bank_transfer.receipt_viewed', 'bank_transfer', $1::uuid, (select business_unit_id from fin.bank_transfers where id = $1::uuid), '{}')", [id]);
    }
    return rows[0];
  });
  if (!found) return null;
  const receiptUrl = store ? await store.signedUrl(found.receipt_path, 300).catch(() => null) : null;
  return { ...toRow(found), receiptType: found.receipt_type, receiptUrl, canApprove: found.can_approve, outstandingKobo: found.outstanding_kobo };
}

async function customerContact(transferId: string) {
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ email: string | null; name: string; number: string; unit: string; invoice_id: string; reference: string; outstanding: string | null }>(
      `select c.email, c.full_name as name, i.number, u.name as unit, i.id as invoice_id, t.reference,
         (select b.outstanding_kobo::text from fin.invoice_balance b where b.invoice_id = i.id) as outstanding
       from fin.bank_transfers t join crm.customers c on c.id = t.customer_id join fin.invoices i on i.id = t.invoice_id
       join core.business_units u on u.id = t.business_unit_id where t.id = $1`,
      [transferId],
    );
    return rows[0]!;
  });
}

/** A fresh pay link for the customer email (the old link keeps working until it expires). */
async function freshLink(invoiceId: string, number: string, origin: string): Promise<string> {
  const { token, hash } = newGuestToken();
  await withTx({ kind: "service" }, (tx) => tx.query("select core.fn_issue_guest_token('invoice', $1, $2)", [invoiceId, hash]));
  return `${origin}${guestInvoicePath(number, token)}`;
}

export async function approveTransfer(
  actor: UserActor,
  input: { id: string; receivedKobo: bigint; receivedOn: string; bankReference: string | null; note: string | null },
  deps: Omit<TransferDeps, "store">,
): Promise<{ allocatedKobo: bigint; excessKobo: bigint }> {
  const r = await withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ allocated_kobo: string; excess_kobo: string }>(
      "select * from fin.fn_approve_bank_transfer($1, $2, $3, $4, $5)",
      [input.id, input.receivedKobo.toString(), input.receivedOn, input.bankReference, input.note],
    );
    return rows[0]!;
  });
  const result = { allocatedKobo: BigInt(r.allocated_kobo), excessKobo: BigInt(r.excess_kobo) };
  await (async () => {
    const c = await customerContact(input.id);
    if (!c.email) return;
    const link = await freshLink(c.invoice_id, c.number, deps.origin);
    const left = c.outstanding && BigInt(c.outstanding) > 0n ? formatNaira(BigInt(c.outstanding)) : null;
    await deps.sendEmail(paymentReceived({ to: c.email, name: c.name, amount: formatNaira(input.receivedKobo), invoiceNumber: c.number, unit: c.unit,
      invoiceUrl: link, method: "transfer", paidOn: formatDate(new Date(`${input.receivedOn}T12:00:00+01:00`)), balance: left }));
  })().catch((e) => console.error("approval email failed", (e as Error).message));
  return result;
}

export async function rejectTransfer(actor: UserActor, input: { id: string; reason: string }, deps: Omit<TransferDeps, "store">) {
  await withTx(actor, (tx) => tx.query("select fin.fn_reject_bank_transfer($1, $2)", [input.id, input.reason]));
  await (async () => {
    const c = await customerContact(input.id);
    if (!c.email) return;
    const link = await freshLink(c.invoice_id, c.number, deps.origin);
    await deps.sendEmail(transferRejected({ to: c.email, name: c.name, unit: c.unit, invoiceNumber: c.number, reason: input.reason, invoiceUrl: link }));
  })().catch((e) => console.error("rejection email failed", (e as Error).message));
}

/** Staff create a pay link to send to a customer (WhatsApp, email). Shown once: only its hash is stored. */
export async function issuePayLink(actor: UserActor, number: string, origin: string): Promise<string> {
  if (!NUMBER.test(number)) throw new DomainError("VALIDATION_FAILED", "Enter an invoice number like INV-2026-000123.", { number: "Check the invoice number." });
  const { token, hash } = newGuestToken();
  await withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string }>("select id from fin.invoices where number = upper($1)", [number]);
    if (!rows[0]) throw new DomainError("NOT_FOUND", "No invoice with that number that you can see.", { number: "Not found." });
    await tx.query("select fin.fn_issue_invoice_link($1, $2)", [rows[0].id, hash]);
  });
  return `${origin}${guestInvoicePath(number.toUpperCase(), token)}`;
}

export async function listBankAccounts(actor: UserActor) {
  return withTx(actor, async (tx) => {
    const { rows } = await tx.query<{ id: string; bank_name: string; account_name: string; account_number: string; is_active: boolean; unit_name: string | null; unit_id: string | null }>(
      `select a.id, a.bank_name, a.account_name, a.account_number, a.is_active, u.name as unit_name, a.business_unit_id as unit_id
       from fin.bank_accounts a left join core.business_units u on u.id = a.business_unit_id order by a.is_active desc, u.name nulls first, a.created_at`,
    );
    const units = await tx.query<{ id: string; name: string }>(
      "select id, name from core.business_units u where status = 'active' and exists (select 1 from core.auth_units_with('finance.offline.approve') x where x = u.id) order by name",
    );
    const { rows: g } = await tx.query<{ global: boolean }>("select core.auth_has_permission('finance.offline.approve', null) as global");
    return { accounts: rows, units: units.rows, canAddShared: g[0]?.global ?? false };
  });
}

export async function saveBankAccount(actor: UserActor, a: { id: string | null; unitId: string | null; bank: string; name: string; number: string; active: boolean }) {
  await withTx(actor, (tx) => tx.query("select fin.fn_save_bank_account($1, $2, $3, $4, $5, $6)", [a.id, a.unitId, a.bank, a.name, a.number, a.active]));
}

/**
 * The accounts a published event's invoices show (its business's own first, else the shared ones), for an event
 * page that lists them before checkout (D-065). Account details only; read server-side with the service role.
 */
export async function publicAccountsForEvent(slug: string): Promise<{ bank: string; name: string; number: string }[]> {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return [];
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ a: { bank: string; name: string; number: string }[] | null }>(
      "select fin.accounts_for_unit(e.business_unit_id) as a from evt.events e where e.slug = $1 and e.status = 'published'",
      [slug],
    );
    return rows[0]?.a ?? [];
  });
}
