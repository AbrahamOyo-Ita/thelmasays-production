import "server-only";
import type { Actor } from "@/lib/db/server";
import { authConfigured } from "@/lib/supabase/config";
import { supabaseServer } from "@/lib/supabase/server";
import { lastAuthenticatedAt } from "./gate";

export type UserActor = Extract<Actor, { kind: "user" }> & { authenticatedAt: number | null };

/**
 * Resolve the signed-in user from the Supabase session cookie. getClaims() verifies the JWT signature
 * (JWKS), so a forged cookie never becomes an actor. Permissions are NOT read from the token: Postgres
 * reads them per query, so a revoked role stops working on the next request (FND-AUTH-05).
 */
export async function getActor(): Promise<UserActor | { kind: "anon" }> {
  if (!authConfigured()) return { kind: "anon" };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return { kind: "anon" };
  return {
    kind: "user",
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : undefined,
    aal: claims.aal === "aal2" ? "aal2" : "aal1",
    authenticatedAt: lastAuthenticatedAt(claims.amr),
  };
}
