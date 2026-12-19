"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStaffSession } from "@/lib/auth/staff";
import { withTx } from "@/lib/db/server";
import { fromDatabaseError } from "@/lib/db/errors";
import { parseNairaInput } from "@/domain/ops/quote-money";

export type QuoteState = { ok: boolean; message: string; at: number } | null;
const state = (ok: boolean, message: string): QuoteState => ({ ok, message, at: Date.now() });
const uuid = z.uuid();

async function run(enquiryId: string, fn: (actor: Extract<Awaited<ReturnType<typeof getStaffSession>>, { mode: "live" }>["actor"]) => Promise<string>): Promise<QuoteState> {
  const session = await getStaffSession();
  if (session.mode !== "live") return state(false, "Sign in as a manager to edit quotes.");
  try {
    const message = await fn(session.actor);
    revalidatePath(`/admin/operations/quotes/${enquiryId}`);
    revalidatePath("/admin/operations");
    return state(true, message);
  } catch (error) { return state(false, fromDatabaseError(error).message); }
}

export async function createQuoteDraft(_: QuoteState, form: FormData): Promise<QuoteState> {
  const parsed = z.object({ enquiryId: uuid, key: uuid }).safeParse({ enquiryId: form.get("enquiryId"), key: form.get("key") });
  if (!parsed.success) return state(false, "Reload the page and try again.");
  return run(parsed.data.enquiryId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_create_quote($1, $2)", [parsed.data.enquiryId, parsed.data.key]));
    return "Draft quote created.";
  });
}

export async function addQuoteLine(_: QuoteState, form: FormData): Promise<QuoteState> {
  const parsed = z.object({ enquiryId: uuid, quoteId: uuid, kind: z.enum(["service","extra","transport"]),
    label: z.string().trim().min(2).max(200), quantity: z.coerce.number().int().min(1).max(1000),
    price: z.string() }).safeParse({
    enquiryId: form.get("enquiryId"), quoteId: form.get("quoteId"), kind: form.get("kind"), label: form.get("label"),
    quantity: form.get("quantity"), price: form.get("price"),
  });
  if (!parsed.success) return state(false, "Check the line name, quantity and price.");
  let price: bigint;
  try { price = parseNairaInput(parsed.data.price); }
  catch { return state(false, "Enter a valid naira amount with up to two decimal places."); }
  return run(parsed.data.enquiryId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_add_quote_line($1, $2::ops.catalogue_kind, $3, $4, $5)",
      [parsed.data.quoteId, parsed.data.kind, parsed.data.label, parsed.data.quantity, price.toString()]));
    return "Line added.";
  });
}

export async function removeQuoteLine(_: QuoteState, form: FormData): Promise<QuoteState> {
  const parsed = z.object({ enquiryId: uuid, lineId: uuid }).safeParse({ enquiryId: form.get("enquiryId"), lineId: form.get("lineId") });
  if (!parsed.success) return state(false, "Choose a quote line.");
  return run(parsed.data.enquiryId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_remove_quote_line($1)", [parsed.data.lineId]));
    return "Line removed.";
  });
}

export async function saveQuoteTerms(_: QuoteState, form: FormData): Promise<QuoteState> {
  const parsed = z.object({ enquiryId: uuid, quoteId: uuid, terms: z.string().trim().max(2000) }).safeParse({
    enquiryId: form.get("enquiryId"), quoteId: form.get("quoteId"), terms: form.get("terms") ?? "",
  });
  if (!parsed.success) return state(false, "Keep terms under 2,000 characters.");
  return run(parsed.data.enquiryId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_set_quote_terms($1, $2)", [parsed.data.quoteId, parsed.data.terms]));
    return "Terms saved.";
  });
}

export async function sendQuote(_: QuoteState, form: FormData): Promise<QuoteState> {
  const parsed = z.object({ enquiryId: uuid, quoteId: uuid }).safeParse({
    enquiryId: form.get("enquiryId"), quoteId: form.get("quoteId"),
  });
  if (!parsed.success) return state(false, "Choose a draft quote.");
  return run(parsed.data.enquiryId, async (actor) => {
    await withTx(actor, (tx) => tx.query("select ops.fn_quote_transition($1, 'sent')", [parsed.data.quoteId]));
    return "Quote sent. The private status page now shows it.";
  });
}
