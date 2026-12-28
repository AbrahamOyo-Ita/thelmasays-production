import "server-only";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { bucketFor, clientAddress, memoryHit, type Limit } from "./rate-limit";

/** Counts the request against every window; allowed only if all windows allow it. */
export async function allowRequestAll(headers: Headers, limits: Limit[]): Promise<{ ok: boolean; retryAfter: number }> {
  let retryAfter = 0;
  for (const limit of limits) {
    if (!(await allowRequest(headers, limit))) retryAfter = Math.max(retryAfter, limit.windowSeconds);
  }
  return { ok: retryAfter === 0, retryAfter };
}

/**
 * Counts one request against the limit. Returns true while allowed.
 * Fails open: if the counter itself errors, the visitor is let through and the error is logged,
 * because blocking a real customer is worse than letting one extra request in.
 */
export async function allowRequest(headers: Headers, limit: Limit): Promise<boolean> {
  const bucket = bucketFor(limit.scope, clientAddress(headers));
  if (!databaseConfigured()) return memoryHit(bucket, limit);
  try {
    return await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ ok: boolean }>("select core.fn_rate_limit_hit($1, $2, $3) as ok", [
        bucket,
        limit.windowSeconds,
        limit.max,
      ]);
      return rows[0]?.ok ?? true;
    });
  } catch (error) {
    console.error("rate limit check failed; allowing request", { scope: limit.scope, error: (error as Error).message });
    return true;
  }
}
