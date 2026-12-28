"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";
import { parseNairaInput } from "@/domain/ops/quote-money";

export type ProjectActionState = { ok: boolean; message: string; at: number } | null;
const state = (ok: boolean, message: string): ProjectActionState => ({ ok, message, at: Date.now() });
const uuid = z.uuid();

async function run(id: string, fn: (actor: Extract<Awaited<ReturnType<typeof getStaffSession>>, { mode: "live" }>["actor"]) => Promise<void>): Promise<ProjectActionState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return state(false, "Sign in to manage the project.");
  try {
    await fn(session.actor);
    revalidatePath(`/admin/operations/productions/${id}`);
    revalidatePath("/admin/operations/productions");
    return state(true, "Saved.");
  } catch (error) { return state(false, fromDatabaseError(error).message); }
}

export async function issueProductionMilestone(_: ProjectActionState, form: FormData): Promise<ProjectActionState> {
  const parsed = z.object({ projectId: uuid, key: uuid, name: z.string().trim().min(2).max(200),
    amount: z.string(), dueDate: z.iso.date() }).safeParse({
    projectId: form.get("projectId"), key: form.get("key"), name: form.get("name"),
    amount: form.get("amount"), dueDate: form.get("dueDate"),
  });
  if (!parsed.success) return state(false, "Check the milestone name, amount and due date.");
  let amount: bigint;
  try { amount = parseNairaInput(parsed.data.amount); }
  catch { return state(false, "Enter a valid naira amount."); }
  if (amount <= 0n) return state(false, "Milestone amount must be more than zero.");
  return run(parsed.data.projectId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_create_production_milestone($1,$2,$3,$4,$5)",
      [parsed.data.projectId, parsed.data.name, amount.toString(), parsed.data.dueDate, parsed.data.key]));
  });
}

export async function completeProductionProject(_: ProjectActionState, form: FormData): Promise<ProjectActionState> {
  const parsed = z.object({ projectId: uuid }).safeParse({ projectId: form.get("projectId") });
  if (!parsed.success) return state(false, "Choose a project.");
  return run(parsed.data.projectId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_production_project_transition($1,'completed','Delivered')", [parsed.data.projectId]));
  });
}

export async function saveProductionPortfolioCopy(_: ProjectActionState, form: FormData): Promise<ProjectActionState> {
  const parsed = z.object({ projectId: uuid, title: z.string().trim().min(2).max(200),
    summary: z.string().trim().min(5).max(1000) }).safeParse({
    projectId: form.get("projectId"), title: form.get("title"), summary: form.get("summary"),
  });
  if (!parsed.success) return state(false, "Add a title and short summary approved for publication.");
  return run(parsed.data.projectId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_set_production_portfolio_copy($1,$2,$3)",
      [parsed.data.projectId, parsed.data.title, parsed.data.summary]));
  });
}

export async function recordProductionConsent(_: ProjectActionState, form: FormData): Promise<ProjectActionState> {
  const parsed = z.object({ projectId: uuid, source: z.string().trim().min(5).max(500) }).safeParse({
    projectId: form.get("projectId"), source: form.get("source"),
  });
  if (!parsed.success) return state(false, "Record how the client gave portfolio consent.");
  return run(parsed.data.projectId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_record_production_consent($1,$2)",
      [parsed.data.projectId, parsed.data.source]));
  });
}

export async function publishProductionProject(_: ProjectActionState, form: FormData): Promise<ProjectActionState> {
  const parsed = z.object({ projectId: uuid }).safeParse({ projectId: form.get("projectId") });
  if (!parsed.success) return state(false, "Choose a project.");
  return run(parsed.data.projectId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_publish_production_project($1)", [parsed.data.projectId]));
  });
}
