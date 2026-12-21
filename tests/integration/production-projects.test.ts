import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { adminDb, createUser, userActor } from "./helpers";

async function wonBrief() {
  const key = randomUUID();
  const details = { service: "film", summary: "Create a short event film", deliverables: "One film",
    deadline: "2027-04-01", budgetRange: "To discuss", referenceLinks: [] };
  return withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ enquiry_id: string; reference: string }>(
      "select enquiry_id,reference from crm.fn_intake_enquiry('productions','film','web_form','Client Ada',$1,null,$2::jsonb,'{}',$3)",
      [`${key}@example.test`, JSON.stringify(details), key],
    );
    await tx.query("select ops.fn_record_production_brief($1,$2::jsonb)", [rows[0]!.enquiry_id, JSON.stringify(details)]);
    await tx.query("select crm.fn_enquiry_transition($1,'won')", [rows[0]!.enquiry_id]);
    return rows[0]!;
  });
}

describe("production projects", () => {
  it("converts a Won brief once and denies another unit", async () => {
    const brief = await wonBrief();
    const automatic = await adminDb().query<{ id: string }>(
      "select id from ops.production_projects where enquiry_id=$1", [brief.enquiry_id]);
    expect(automatic.rows).toHaveLength(1);
    const key = randomUUID();
    const convert = async () => withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>("select ops.fn_convert_production_enquiry($1,$2) id", [brief.enquiry_id, key]);
      return rows[0]!.id;
    });
    const id = await convert();
    expect(await convert()).toBe(id);
    const row = await adminDb().query<{ reference: string; status: string }>(
      "select reference,status::text from ops.production_projects where id=$1", [id]);
    expect(row.rows[0]).toEqual({ reference: brief.reference, status: "active" });
    const coach = await createUser("unit_manager", "coaching");
    const hidden = await withTx(userActor(coach, "aal2"), (tx) =>
      tx.query("select * from ops.production_projects where id=$1", [id]));
    expect(hidden.rows).toHaveLength(0);
  });

  it("requires recorded client consent and staff approval before public portfolio", async () => {
    const brief = await wonBrief();
    const id = await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>("select ops.fn_convert_production_enquiry($1,$2) id",
        [brief.enquiry_id, randomUUID()]);
      return rows[0]!.id;
    });
    await expect(withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_publish_production_project($1)", [id]))).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_production_project_transition($1,'completed','Delivered')", [id]));
    await withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_set_production_portfolio_copy($1,'Event film','A finished event film')", [id]));
    await withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_record_production_consent($1,'Client approval by email')", [id]));
    await withTx({ kind: "service" }, (tx) => tx.query("select ops.fn_publish_production_project($1)", [id]));
    const publicRows = await withTx({ kind: "anon" }, (tx) =>
      tx.query<{ reference: string }>("select reference from core.fn_public_production_portfolio() where reference=$1", [brief.reference]));
    expect(publicRows.rows).toHaveLength(1);
  });
});
