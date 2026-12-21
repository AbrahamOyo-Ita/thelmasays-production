import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { adminDb, createUser, userActor } from "./helpers";
import { submitProductionBrief } from "@/app/(public)/work-with-thelma/productions/actions";
import { POST as uploadBriefFile } from "@/app/api/productions/brief-files/route";

async function brief() {
  const key = randomUUID();
  const details = { service: "video_production", summary: "Create a short event film",
    deliverables: "A final film and two short clips", deadline: "2027-04-01",
    budgetRange: "To discuss", referenceLinks: ["https://example.test/reference"] };
  return withTx({ kind: "service" }, async (tx) => {
    const intake = await tx.query<{ enquiry_id: string; reference: string }>(
      "select enquiry_id,reference from crm.fn_intake_enquiry('productions',$1,'web_form','Client Ada',$2,null,$3::jsonb,'{}',$4)",
      [details.service, `${key}@example.test`, JSON.stringify(details), key],
    );
    await tx.query("select ops.fn_record_production_brief($1,$2::jsonb)",
      [intake.rows[0]!.enquiry_id, JSON.stringify(details)]);
    return intake.rows[0]!;
  });
}

describe("production briefs", () => {
  it("accepts a public brief and stores its checked file through the upload route", async () => {
    const key = randomUUID();
    const submitted = await submitProductionBrief({ service: "video_production", summary: "Create a short event film",
      deliverables: "A final film and two clips", deadline: "2027-04-01", budgetRange: "To discuss",
      referenceLinks: ["https://example.test/reference"], name: "Client Ada", email: `${key}@example.test`,
      idempotencyKey: key });
    expect(submitted.ok).toBe(true);
    if (!submitted.ok) return;
    const uploadKey = randomUUID();
    const upload = () => {
      const form = new FormData();
      form.set("reference", submitted.reference);
      form.set("token", submitted.token);
      form.set("file", new File([new TextEncoder().encode("%PDF-1.4\n1 0 obj\n")], "brief.pdf", { type: "application/pdf" }));
      return uploadBriefFile(new Request("https://example.test/api/productions/brief-files", { method: "POST",
        headers: { "idempotency-key": uploadKey }, body: form }));
    };
    const first = await upload();
    expect(first.status).toBe(200);
    const body = await first.json() as { fileId: string; demo: boolean };
    expect(body.demo).toBe(false);
    const replay = await upload();
    expect((await replay.json() as { fileId: string }).fileId).toBe(body.fileId);
    const row = await adminDb().query<{ n: string }>(
      `select count(*)::text n from ops.production_brief_files f join crm.enquiries e on e.id=f.enquiry_id
       where e.reference=$1`, [submitted.reference]);
    expect(row.rows[0]!.n).toBe("1");
  });

  it("creates one brief under the CRM enquiry and keeps it private by unit", async () => {
    const made = await brief();
    const row = await adminDb().query<{ service_key: string; deadline: Date; links: string[] }>(
      "select service_key,deadline,reference_links links from ops.production_briefs where enquiry_id=$1", [made.enquiry_id],
    );
    expect(row.rows[0]!.service_key).toBe("video_production");
    expect(row.rows[0]!.links).toEqual(["https://example.test/reference"]);
    const coach = await createUser("unit_manager", "coaching");
    const hidden = await withTx(userActor(coach, "aal2"), (tx) =>
      tx.query("select * from ops.production_briefs where enquiry_id=$1", [made.enquiry_id]));
    expect(hidden.rows).toHaveLength(0);
    await expect(withTx({ kind: "anon" }, (tx) =>
      tx.query("select * from ops.production_briefs where enquiry_id=$1", [made.enquiry_id])))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("accepts at most five private files with idempotent keys", async () => {
    const made = await brief();
    for (let i = 0; i < 5; i++) {
      const key = randomUUID();
      const path = `production-briefs/${made.enquiry_id}/${key}.pdf`;
      const id = await withTx({ kind: "service" }, async (tx) => {
        const { rows } = await tx.query<{ id: string }>(
          "select ops.fn_attach_production_file($1,$2,$3,'application/pdf',100,$4) id",
          [made.enquiry_id, path, `reference-${i}.pdf`, key],
        );
        return rows[0]!.id;
      });
      if (i === 0) {
        const replay = await withTx({ kind: "service" }, async (tx) => {
          const { rows } = await tx.query<{ id: string }>(
            "select ops.fn_attach_production_file($1,$2,$3,'application/pdf',100,$4) id",
            [made.enquiry_id, path, `reference-${i}.pdf`, key],
          );
          return rows[0]!.id;
        });
        expect(replay).toBe(id);
      }
    }
    await expect(withTx({ kind: "service" }, (tx) => tx.query(
      "select ops.fn_attach_production_file($1,$2,'extra.pdf','application/pdf',100,$3)",
      [made.enquiry_id, `production-briefs/${made.enquiry_id}/${randomUUID()}.pdf`, randomUUID()],
    ))).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    const count = await adminDb().query<{ n: string }>("select count(*)::text n from ops.production_brief_files where enquiry_id=$1", [made.enquiry_id]);
    expect(count.rows[0]!.n).toBe("5");
  });
});
