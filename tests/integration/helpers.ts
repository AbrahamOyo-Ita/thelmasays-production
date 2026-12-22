import { randomUUID } from "node:crypto";
import pg from "pg";
import { withTx, type Actor } from "@/lib/db/server";

let admin: pg.Pool | undefined;

/** Superuser connection for test setup only (creating auth users, granting roles, ageing rows). */
export function adminDb(): pg.Pool {
  admin ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  return admin;
}

export async function closeAdmin() {
  await admin?.end();
  admin = undefined;
}

export async function createUser(role?: string, unitSlug?: string, name = "Test Staff"): Promise<{ id: string; email: string }> {
  const email = `${randomUUID().slice(0, 8)}@example.test`;
  const { rows } = await adminDb().query<{ id: string }>(
    "insert into auth.users (email, email_confirmed_at, raw_user_meta_data) values ($1, now(), jsonb_build_object('full_name', $2::text)) returning id",
    [email, name],
  );
  const id = rows[0]!.id;
  if (role) {
    await adminDb().query(
      `insert into core.staff_memberships (user_id, role_id, business_unit_id)
       select $1, r.id, (select id from core.business_units where slug = $3) from core.roles r where r.key = $2`,
      [id, role, unitSlug ?? null],
    );
  }
  return { id, email };
}

export function userActor(user: { id: string; email: string }, aal: "aal1" | "aal2" = "aal1"): Actor {
  return { kind: "user", userId: user.id, email: user.email, aal };
}

/** A customer with one order and one issued invoice, created the way the server does it. */
export async function makeInvoice(amountKobo: bigint, opts: { email?: string } = {}) {
  return withTx({ kind: "service" }, async (tx) => {
    const enquiry = await tx.query<{ customer_id: string }>(
      "select customer_id from crm.fn_intake_enquiry('crystal-clean', 'deep_clean', 'web_form', 'Test Customer', $1, null)",
      [opts.email ?? `${randomUUID().slice(0, 8)}@example.test`],
    );
    const customerId = enquiry.rows[0]!.customer_id;
    const order = await tx.query<{ id: string }>(
      "select fin.fn_create_order((select id from core.business_units where slug = 'crystal-clean'), $1, 'Deep clean', 'booking', $2) as id",
      [customerId, randomUUID()],
    );
    const invoice = await tx.query<{ id: string }>("select fin.fn_issue_invoice($1, 'deposit', $2) as id", [
      order.rows[0]!.id,
      amountKobo.toString(),
    ]);
    return { customerId, orderId: order.rows[0]!.id, invoiceId: invoice.rows[0]!.id };
  });
}

export async function invoiceBalance(invoiceId: string) {
  const { rows } = await adminDb().query<{ paid_kobo: string; refunded_kobo: string; payment_status: string; outstanding_kobo: string }>(
    "select paid_kobo, refunded_kobo, payment_status, outstanding_kobo from fin.invoice_balance where invoice_id = $1",
    [invoiceId],
  );
  return rows[0]!;
}

export async function count(sql: string, params: unknown[] = []): Promise<number> {
  const { rows } = await adminDb().query<{ n: string }>(`select count(*) as n from (${sql}) t`, params);
  return Number(rows[0]!.n);
}

export function signedHeaders(signature: string): Headers {
  return new Headers({ "x-paystack-signature": signature, "content-type": "application/json" });
}
