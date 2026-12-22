import "server-only";
import { withTx, type Actor } from "@/lib/db/server";

/**
 * D-028: local review without Supabase Auth. Signs every request in as the seeded user with this email.
 * Never runs in production: the check here is the second guard after the NODE_ENV check in getActor.
 */
const cache = new Map<string, string>();

export async function devActor(email: string): Promise<Actor> {
  if (process.env.NODE_ENV === "production") throw new Error("DEV_ACTOR_EMAIL must never be set in production");
  let id = cache.get(email);
  if (!id) {
    const rows = await withTx({ kind: "service" }, async (tx) => (await tx.query<{ id: string }>("select id from auth.users where email = $1", [email.toLowerCase()])).rows);
    if (!rows[0]) return { kind: "anon" };
    id = rows[0].id;
    cache.set(email, id);
  }
  // aal2 so sensitive keys behave as they will for an MFA-verified owner.
  return { kind: "user", userId: id, email, aal: "aal2" };
}
