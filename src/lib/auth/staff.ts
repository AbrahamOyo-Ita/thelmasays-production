import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { authConfigured } from "@/lib/supabase/config";
import { demoAllowed } from "@/lib/demo";
import { supabaseServer } from "@/lib/supabase/server";
import { getActor, type UserActor } from "./actor";
import { decideAdminAccess, type GateResult } from "./gate";

export type StaffSession =
  | { mode: "demo" }
  | { mode: "live"; actor: UserActor; name: string; needsMfa: boolean }
  | { mode: "blocked"; result: Extract<GateResult, { kind: "redirect" }> }
  | { mode: "unavailable"; reason: string };

/** Current admin path, set by the proxy so redirects can come back here after sign-in. */
async function currentPath(): Promise<string> {
  return (await headers()).get("x-ts-path") ?? "/admin";
}

/** One evaluation per request (React cache). Pages, layouts and repositories all call it. */
export const getStaffSession = cache(async (): Promise<StaffSession> => {
  if (!authConfigured()) {
    return demoAllowed() ? { mode: "demo" } : { mode: "unavailable", reason: "Sign-in is not connected on this live site." };
  }
  if (!databaseConfigured()) return { mode: "unavailable", reason: "The database is not connected yet." };
  const path = await currentPath();
  const actor = await getActor();
  if (actor.kind !== "user") {
    return { mode: "blocked", result: decideAdminAccess({ signedIn: false, isStaff: false, needsMfa: false, aal: "aal1", hasVerifiedFactor: false, path }) as Extract<GateResult, { kind: "redirect" }> };
  }
  const [access, aal] = await Promise.all([
    withTx(actor, async (tx) => {
      const { rows } = await tx.query<{ is_staff: boolean; needs_mfa: boolean; full_name: string | null }>("select * from core.fn_my_access()");
      return rows[0] ?? { is_staff: false, needs_mfa: false, full_name: null };
    }),
    (await supabaseServer()).auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const result = decideAdminAccess({
    signedIn: true,
    isStaff: access.is_staff,
    needsMfa: access.needs_mfa,
    aal: actor.aal,
    hasVerifiedFactor: aal.data?.nextLevel === "aal2",
    path,
  });
  if (result.kind === "redirect") return { mode: "blocked", result };
  return { mode: "live", actor, name: access.full_name ?? "Team member", needsMfa: access.needs_mfa };
});

/** For pages: redirect anyone who may not be here. Returns the session for live or demo mode. */
export async function requireStaff(): Promise<Exclude<StaffSession, { mode: "blocked" }>> {
  const s = await getStaffSession();
  if (s.mode === "blocked") redirect(s.result.to);
  return s;
}
