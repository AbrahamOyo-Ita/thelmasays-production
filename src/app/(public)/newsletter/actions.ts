"use server";

import { confirmSubscription, unsubscribe, type ConfirmResult } from "@/domain/cms/articles";
import { databaseConfigured } from "@/lib/db/server";

export type NewsletterState = { done: ConfirmResult | "unsubscribed_now" | "error" } | null;

/** WEB-011: confirmation needs a tap, so link scanners in mail apps cannot confirm on someone's behalf. */
export async function confirmAction(_: NewsletterState, form: FormData): Promise<NewsletterState> {
  if (!databaseConfigured()) return { done: "error" };
  try {
    return { done: await confirmSubscription(String(form.get("t") ?? "")) };
  } catch {
    return { done: "error" };
  }
}

export async function unsubscribeAction(_: NewsletterState, form: FormData): Promise<NewsletterState> {
  if (!databaseConfigured()) return { done: "error" };
  try {
    await unsubscribe(String(form.get("t") ?? ""));
    // Same answer whether or not the link matched: the page never reveals who is subscribed.
    return { done: "unsubscribed_now" };
  } catch {
    return { done: "error" };
  }
}
