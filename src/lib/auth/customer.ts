import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { databaseConfigured } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { authConfigured } from "@/lib/supabase/config";
import { supabaseServer } from "@/lib/supabase/server";
import { getActor, type UserActor } from "./actor";
import { ACCOUNT_SIGN_IN, accountSignInFor } from "./customer-gate";

export type CustomerSession =
  | { mode: "demo" }
  | { mode: "live"; actor: UserActor; email: string }
  | { mode: "unverified"; email: string }
  | { mode: "signed_out" }
  | { mode: "unavailable"; reason: string };

/** One per request. "verified" comes from Supabase (email_confirmed_at), not from the browser. */
export const getCustomerSession = cache(async (): Promise<CustomerSession> => {
  if (!authConfigured()) return demoAllowed() ? { mode: "demo" } : { mode: "unavailable", reason: "Accounts are not switched on yet." };
  if (!databaseConfigured()) return { mode: "unavailable", reason: "Accounts are not connected yet." };
  const actor = await getActor();
  if (actor.kind !== "user") return { mode: "signed_out" };
  const { data } = await (await supabaseServer()).auth.getUser();
  const email = data.user?.email ?? actor.email ?? "";
  if (!data.user?.email_confirmed_at) return { mode: "unverified", email };
  return { mode: "live", actor, email };
});

/** For portal pages: signed out goes to sign in, unconfirmed goes to the check-email screen (FND-ID-01). */
export async function requireCustomer(path = "/account"): Promise<Extract<CustomerSession, { mode: "demo" | "live" | "unavailable" }>> {
  const s = await getCustomerSession();
  if (s.mode === "signed_out") redirect(path === "/account" ? ACCOUNT_SIGN_IN : accountSignInFor(path));
  if (s.mode === "unverified") redirect("/account/check-email");
  return s;
}
