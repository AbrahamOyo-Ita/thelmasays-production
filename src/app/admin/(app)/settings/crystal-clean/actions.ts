"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";
import { parseNairaInput } from "@/domain/ops/quote-money";

export type SettingsState = { ok: boolean; message: string; at: number } | null;
const result = (ok: boolean, message: string): SettingsState => ({ ok, message, at: Date.now() });

async function run(fn: (actor: Extract<Awaited<ReturnType<typeof getStaffSession>>, { mode: "live" }>["actor"]) => Promise<void>): Promise<SettingsState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return result(false, "Sign in with a manager account to save settings.");
  try {
    await fn(session.actor);
    revalidatePath("/admin/settings/crystal-clean");
    revalidatePath("/services/crystal-clean/request");
    return result(true, "Saved.");
  } catch (error) {
    return result(false, fromDatabaseError(error).message);
  }
}

export async function saveArea(_: SettingsState, form: FormData): Promise<SettingsState> {
  const parsed = z.object({ city: z.string().trim().min(2).max(80), area: z.string().trim().min(2).max(80),
    id: z.union([z.uuid(), z.literal("")]), active: z.enum(["true", "false"]) }).safeParse({
    id: form.get("id") ?? "", city: form.get("city"), area: form.get("area"), active: form.get("active") ?? "false",
  });
  if (!parsed.success) return result(false, "Enter a city and area.");
  return run(async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_save_service_area($1, $2, $3, $4)", [
      parsed.data.id || null, parsed.data.city, parsed.data.area, parsed.data.active === "true",
    ]));
  });
}

export async function saveServiceRule(_: SettingsState, form: FormData): Promise<SettingsState> {
  const parsed = z.object({ service: z.enum(["residential","deep","office","post_construction"]),
    mode: z.enum(["none","percentage","fixed"]), percent: z.coerce.number().int().min(0).max(100),
    fixed: z.string(), days: z.coerce.number().int().min(1).max(90) }).safeParse({
    service: form.get("service"), mode: form.get("mode"), percent: form.get("percent"), fixed: form.get("fixed") ?? "",
    days: form.get("days"),
  });
  if (!parsed.success) return result(false, "Check the deposit rule and quote validity.");
  let fixedKobo: bigint | null = null;
  try {
    if (parsed.data.mode === "fixed") fixedKobo = parseNairaInput(parsed.data.fixed);
  } catch { return result(false, "Enter a fixed deposit in naira, with up to two decimal places."); }
  return run(async (actor) => {
    await withTx(actor, (tx) => tx.query(
      "select ops.fn_save_cleaning_service($1, $2::ops.deposit_mode, $3, $4, $5)",
      [parsed.data.service, parsed.data.mode, parsed.data.percent, fixedKobo?.toString() ?? null, parsed.data.days],
    ));
  });
}

export async function saveCatalogueItem(_: SettingsState, form: FormData): Promise<SettingsState> {
  const parsed = z.object({ id: z.union([z.uuid(), z.literal("")]), kind: z.enum(["service","extra","transport"]),
    name: z.string().trim().min(2).max(120), price: z.string(), active: z.enum(["true","false"]) }).safeParse({
    id: form.get("id") ?? "", kind: form.get("kind"), name: form.get("name"),
    price: form.get("price") ?? "", active: form.get("active") ?? "false",
  });
  if (!parsed.success) return result(false, "Check the item name and type.");
  let price: bigint | null = null;
  try { if (parsed.data.price.trim()) price = parseNairaInput(parsed.data.price); }
  catch { return result(false, "Enter a valid naira price, or leave it blank."); }
  return run(async (actor) => {
    await withTx(actor, (tx) => tx.query(
      "select ops.fn_save_catalogue_item($1, $2::ops.catalogue_kind, $3, $4, $5)",
      [parsed.data.id || null, parsed.data.kind, parsed.data.name, price?.toString() ?? null, parsed.data.active === "true"],
    ));
  });
}

export async function saveCancellationPolicy(_: SettingsState, form: FormData): Promise<SettingsState> {
  const parsed = z.object({ cutoff: z.coerce.number().int().min(0).max(720), refund: z.coerce.number().int().min(0).max(100) }).safeParse({ cutoff: form.get("cutoff"), refund: form.get("refund") });
  if (!parsed.success) return result(false, "Enter a valid cutoff and refund percent.");
  return run(async (actor) => { await withTx(actor, (tx) => tx.query(
    "select ops.fn_save_cancellation_policy((select id from core.business_units where slug = 'crystal-clean'), $1, $2)",
    [parsed.data.cutoff, parsed.data.refund],
  )); });
}
