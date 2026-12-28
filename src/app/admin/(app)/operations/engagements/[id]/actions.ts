"use server";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";
import { getFileStore } from "@/lib/storage";
import { sniffReceipt } from "@/lib/receipt-file";

export type EngagementState = { ok: boolean; message: string } | null;
const result = (ok: boolean, message: string): EngagementState => ({ ok, message });
async function save(id: string, sql: string, values: unknown[]): Promise<EngagementState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return result(false, "Sign in to manage this engagement.");
  try {
    await withTx(session.actor, (tx) => tx.query(sql, values));
    revalidatePath(`/admin/operations/engagements/${id}`);
    return result(true, "Saved.");
  } catch (error) { return result(false, fromDatabaseError(error).message); }
}
export async function saveEngagementDelivery(_: EngagementState, form: FormData): Promise<EngagementState> {
  const parsed = z.object({ id: z.uuid(), contact: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(7).max(30), dress: z.string().trim().max(200),
    arrival: z.iso.datetime({ local: true }) }).safeParse({
      id: form.get("id"), contact: form.get("contact"), phone: form.get("phone"),
      dress: form.get("dress"), arrival: form.get("arrival") });
  if (!parsed.success) return result(false, "Check the contact and arrival details.");
  const d = parsed.data;
  return save(d.id,"select ops.fn_save_engagement_delivery($1,$2,$3,$4,($5::timestamp at time zone 'Africa/Lagos'))",
    [d.id,d.contact,d.phone,d.dress,d.arrival]);
}
export async function uploadEngagementRunSheet(_: EngagementState, form: FormData): Promise<EngagementState> {
  const parsed = z.object({ id: z.uuid(), key: z.uuid() }).safeParse({ id: form.get("id"), key: form.get("key") });
  const file = form.get("file");
  if (!parsed.success || !(file instanceof File) || file.size<1 || file.size>10*1024*1024) {
    return result(false,"Choose a PDF or image under 10 MB.");
  }
  const session = await getStaffSession();
  if (session.mode !== "live") return result(false,"Sign in to upload the run sheet.");
  const allowed = await withTx(session.actor, async (tx) => {
    const { rows } = await tx.query<{ can_write: boolean }>(
      "select core.auth_has_permission('booking.write',business_unit_id) can_write from ops.bookings where id=$1 and kind='engagement'",
      [parsed.data.id]);
    return rows[0]?.can_write ?? false;
  });
  if (!allowed) return result(false,"You cannot upload to this engagement.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffReceipt(bytes);
  if (!kind) return result(false,"Choose a PDF, JPG, PNG or WebP file.");
  const store = getFileStore();
  if (!store) return result(false,"File storage is unavailable.");
  const digest = createHash("sha256").update(bytes).digest("hex");
  const path = `engagement-run-sheets/${parsed.data.id}/${parsed.data.key}-${digest.slice(0,16)}.${kind.ext}`;
  const filename = file.name.replace(/[\\/\0]/g,"").slice(0,200) || `run-sheet.${kind.ext}`;
  try {
    const existing = await withTx(session.actor, async (tx) => {
      const { rows } = await tx.query<{ run_sheet_path: string | null; run_sheet_key: string | null }>(
        "select run_sheet_path,run_sheet_key from ops.engagement_delivery where booking_id=$1", [parsed.data.id]);
      return rows[0] ?? null;
    });
    if (existing?.run_sheet_key === parsed.data.key) return existing.run_sheet_path === path
      ? result(true,"Run sheet already uploaded.") : result(false,"This upload key belongs to another file.");
    await store.put(path,bytes,kind.type);
    await withTx(session.actor,(tx)=>tx.query("select ops.fn_attach_engagement_run_sheet($1,$2,$3,$4,$5,$6)",
      [parsed.data.id,path,filename,kind.type,file.size,parsed.data.key]));
    revalidatePath(`/admin/operations/engagements/${parsed.data.id}`);
    return result(true,"Run sheet uploaded.");
  } catch (error) { return result(false,fromDatabaseError(error).message); }
}
export async function saveEngagementPortfolio(_: EngagementState, form: FormData): Promise<EngagementState> {
  const parsed = z.object({ id: z.uuid(), title: z.string().trim().min(2).max(200),
    summary: z.string().trim().min(5).max(1000), consent: z.string().trim().min(5).max(500) }).safeParse({
      id: form.get("id"), title: form.get("title"), summary: form.get("summary"), consent: form.get("consent") });
  if (!parsed.success) return result(false,"Add approved copy and the source of organiser consent.");
  const d = parsed.data;
  return save(d.id,"select ops.fn_save_engagement_portfolio($1,$2,$3,$4)",[d.id,d.title,d.summary,d.consent]);
}
export async function publishEngagement(_: EngagementState, form: FormData): Promise<EngagementState> {
  const parsed = z.uuid().safeParse(form.get("id"));
  if (!parsed.success) return result(false,"Choose an engagement.");
  return save(parsed.data,"select ops.fn_publish_engagement($1)",[parsed.data]);
}
