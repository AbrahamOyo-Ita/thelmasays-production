import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { adminDb, createUser, userActor } from "./helpers";

async function engagement() {
  const key = randomUUID();
  const details = { organiser:"Organiser",organisation:"Example Ltd",eventName:"Awards night",eventType:"Awards",
    startsAt:"2027-04-01T10:00:00+01:00",endsAt:"2027-04-01T12:00:00+01:00",venue:"Example Hall",
    city:"Calabar",audienceSize:300,budgetRange:"To discuss",recordingPermission:false,travelRequired:false };
  return withTx({ kind:"service" },async(tx)=>{
    const { rows } = await tx.query<{ enquiry_id:string; reference:string }>(
      "select enquiry_id,reference from crm.fn_intake_enquiry('compere','event','web_form','Organiser',$1,null,$2::jsonb,'{}',$3)",
      [`${key}@example.test`,JSON.stringify(details),key]);
    const e=rows[0]!;
    await tx.query("select ops.fn_record_engagement_request($1,$2::jsonb)",[e.enquiry_id,JSON.stringify(details)]);
    const b=await tx.query<{ id:string }>(`insert into ops.bookings(reference,kind,enquiry_id,business_unit_id,customer_id,
      status,scheduled_start_at,scheduled_end_at) select e.reference,'engagement',e.id,e.business_unit_id,e.customer_id,
      'completed','2027-04-01 10:00+01','2027-04-01 12:00+01' from crm.enquiries e where e.id=$1 returning id`,[e.enquiry_id]);
    return { id:b.rows[0]!.id, reference:e.reference };
  });
}

describe("engagement delivery and portfolio",()=>{
  it("keeps run sheet and contact private, and publishes only with organiser consent",async()=>{
    const e=await engagement();
    await withTx({ kind:"service" },(tx)=>tx.query(
      "select ops.fn_save_engagement_delivery($1,'Ada Obi','+2348012345678','Formal','2027-04-01 09:00+01')",[e.id]));
    const fileKey=randomUUID();
    await withTx({ kind:"service" },(tx)=>tx.query(
      "select ops.fn_attach_engagement_run_sheet($1,$2,'run-sheet.pdf','application/pdf',100,$3)",
      [e.id,`engagement-run-sheets/${e.id}/${fileKey}-0123456789abcdef.pdf`,fileKey]));
    await expect(withTx({ kind:"service" },(tx)=>tx.query("select ops.fn_publish_engagement($1)",[e.id])))
      .rejects.toMatchObject({ code:"VALIDATION_FAILED" });
    await expect(withTx({ kind:"anon" },(tx)=>tx.query(
      "select * from ops.engagement_delivery where booking_id=$1",[e.id])))
      .rejects.toMatchObject({ code:"FORBIDDEN" });
    const other=await createUser("unit_manager","coaching");
    const denied=await withTx(userActor(other,"aal2"),(tx)=>tx.query(
      "select * from ops.engagement_delivery where booking_id=$1",[e.id]));
    expect(denied.rows).toHaveLength(0);
    await withTx({ kind:"service" },(tx)=>tx.query(
      "select ops.fn_save_engagement_portfolio($1,'Awards night','Hosted an awards night','Organiser email approval')",[e.id]));
    await withTx({ kind:"service" },(tx)=>tx.query("select ops.fn_publish_engagement($1)",[e.id]));
    const publicRows=await withTx({ kind:"anon" },(tx)=>tx.query<{ reference:string; title:string }>(
      "select reference,title from core.fn_public_engagement_portfolio() where reference=$1",[e.reference]));
    expect(publicRows.rows[0]).toEqual({ reference:e.reference,title:"Awards night" });
    const privateRow=await adminDb().query<{ contact_name:string; run_sheet_filename:string }>(
      "select contact_name,run_sheet_filename from ops.engagement_delivery where booking_id=$1",[e.id]);
    expect(privateRow.rows[0]).toEqual({ contact_name:"Ada Obi",run_sheet_filename:"run-sheet.pdf" });
  });
});
