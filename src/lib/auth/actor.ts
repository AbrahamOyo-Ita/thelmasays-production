import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Actor } from "@/lib/db/server";
import { devActor } from "./dev-actor";

/**
 * Resolve the signed-in user from the Supabase session cookie. getClaims() verifies the JWT signature
 * (JWKS), so a forged cookie never becomes an actor. Permissions are NOT read from the token: Postgres
 * reads them per query, so a revoked role stops working on the next request (FND-AUTH-05).
 */
export async function getActor(): Promise<Actor> {
  // D-028: local review only. dev-actor refuses to run in production.
  if (process.env.NODE_ENV === "development" && process.env.DEV_ACTOR_EMAIL) return devActor(process.env.DEV_ACTOR_EMAIL);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { kind: "anon" };
  const store = await cookies();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return { kind: "anon" };
  return {
    kind: "user",
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : undefined,
    aal: claims.aal === "aal2" ? "aal2" : "aal1",
  };
}
