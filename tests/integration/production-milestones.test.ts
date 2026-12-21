import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { newGuestToken } from "@/lib/guest-token";
import { adminDb, createUser, userActor } from "./helpers";

describe("production quote versions and milestone invoices", () => {
  it("accepts only the latest sent quote and invoices each milestone with its own due date", async () => {
    const { hash } = newGuestToken();
    const setup = await withTx({ kind: "service" }, async (tx) => {
      const key = randomUUID();
      const details = { service: "film", summary: "Create a short event film", deliverables: "A final film",
        deadline: "2027-04-01", budgetRange: "To discuss", referenceLinks: [] };
      const intake = await tx.query<{ enquiry_id: string; reference: string }>(
        "select enquiry_id,reference from crm.fn_intake_enquiry('productions','film','web_form','Client Ada',$1,null,$2::jsonb,'{}',$3)",
        [`${key}@example.test`, JSON.stringify(details), key],
      );
      const e = intake.rows[0]!;
      await tx.query("select ops.fn_record_production_brief($1,$2::jsonb)", [e.enquiry_id, JSON.stringify(details)]);
      await tx.query("select core.fn_issue_guest_token('enquiry',$1,$2)", [e.enquiry_id, hash]);
      await tx.query(`select ops.fn_save_quote_terms_settings((select id from core.business_units where slug='productions'),
        'percentage',25,null,7)`);
      const q1 = await tx.query<{ id: string }>("select ops.fn_create_quote($1,$2) id", [e.enquiry_id, randomUUID()]);
      await tx.query("select ops.fn_add_quote_line($1,'service','First version',1,18000000)", [q1.rows[0]!.id]);
      await tx.query("select ops.fn_quote_transition($1,'sent')", [q1.rows[0]!.id]);
      const q2 = await tx.query<{ id: string }>("select ops.fn_create_quote($1,$2) id", [e.enquiry_id, randomUUID()]);
      await tx.query("select ops.fn_add_quote_line($1,'service','Final film',1,20000000)", [q2.rows[0]!.id]);
      await tx.query("select ops.fn_quote_transition($1,'sent')", [q2.rows[0]!.id]);
      return { ...e, firstQuote: q1.rows[0]!.id, latestQuote: q2.rows[0]!.id };
    });
    const quoteStatus = await adminDb().query<{ id: string; version: number; status: string }>(
      "select id,version,status::text from ops.quotes where enquiry_id=$1 order by version", [setup.enquiry_id]);
    expect(quoteStatus.rows).toEqual([
      { id: setup.firstQuote, version: 1, status: "superseded" },
      { id: setup.latestQuote, version: 2, status: "sent" },
    ]);
    const accepted = await withTx({ kind: "anon" }, async (tx) => {
      const { rows } = await tx.query<{ order_id: string; deposit_invoice_id: string }>(
        "select * from core.fn_accept_guest_quote($1,$2,$3)", [setup.reference, hash, randomUUID()]);
      return rows[0]!;
    });
    const invoicesBefore = await adminDb().query<{ kind: string; amount_kobo: string }>(
      "select kind::text,amount_kobo from fin.invoices where order_id=$1", [accepted.order_id]);
    expect(invoicesBefore.rows).toEqual([{ kind: "deposit", amount_kobo: "5000000" }]);
    const project = await withTx({ kind: "service" }, async (tx) => {
      await tx.query("select crm.fn_enquiry_transition($1,'won')", [setup.enquiry_id]);
      const { rows } = await tx.query<{ id: string }>("select id from ops.production_projects where enquiry_id=$1", [setup.enquiry_id]);
      return rows[0]!.id;
    });
    const finance = await createUser("finance_officer", "productions");
    const financeView = await withTx(userActor(finance, "aal2"), (tx) =>
      tx.query("select id from ops.production_projects where id=$1", [project]));
    expect(financeView.rows).toHaveLength(1);
    const firstKey = randomUUID();
    await expect(withTx(userActor(finance, "aal1"), (tx) => tx.query(
      "select ops.fn_create_production_milestone($1,'Draft film',8000000,'2027-03-01',$2)", [project, firstKey])))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    const first = await withTx(userActor(finance, "aal2"), async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "select ops.fn_create_production_milestone($1,'Draft film',8000000,'2027-03-01',$2) id", [project, firstKey]);
      return rows[0]!.id;
    });
    expect(first).toBeTruthy();
    await withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_create_production_milestone($1,'Final film',7000000,'2027-03-15',$2)", [project, randomUUID()]));
    await expect(withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_create_production_milestone($1,'Overrun',100,'2027-03-20',$2)", [project, randomUUID()])))
      .rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const installments = await adminDb().query<{ amount_kobo: string; due_at: Date }>(
      "select amount_kobo,due_at from fin.invoices where order_id=$1 and kind='instalment' order by due_at", [accepted.order_id]);
    expect(installments.rows.map((i) => i.amount_kobo)).toEqual(["8000000", "7000000"]);
    expect(installments.rows[0]!.due_at.toISOString()).not.toBe(installments.rows[1]!.due_at.toISOString());
  });
});
