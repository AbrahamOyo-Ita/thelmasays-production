import "server-only";
import { bucketFor, clientAddress, memoryHit, type Limit } from "./rate-limit";

/** Counts one request in a bucket and says whether the bucket is still within its limit. */
export type Hit = (bucket: string, limit: Limit) => Promise<boolean>;

/**
 * D-081: the shared counter, reached through the Supabase Data API with the service role key. The proxy runs on Deno
 * at Netlify's edge, which cannot open a Postgres connection, so no `pg` here. `public.rate_limit_hit` only forwards
 * to `core.fn_rate_limit_hit`, and only the service role may call it. Without Supabase (demo mode, tests) a
 * per-instance memory counter stands in.
 */
export const dataApiHit: Hit = async (bucket, limit) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return memoryHit(bucket, limit);
  const res = await fetch(`${url.replace(/\/+$/, "")}/rest/v1/rpc/rate_limit_hit`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ p_bucket: bucket, p_window_seconds: limit.windowSeconds, p_max: limit.max }),
    cache: "no-store",
    signal: AbortSignal.timeout(2500),
  });
  if (!res.ok) throw new Error(`rate limit counter answered ${res.status}`);
  return (await res.json()) !== false;
};

/** Counts the request against every window; allowed only if all windows allow it. */
export async function allowRequestAll(
  headers: Headers,
  limits: Limit[],
  hit: Hit = dataApiHit,
): Promise<{ ok: boolean; retryAfter: number }> {
  let retryAfter = 0;
  for (const limit of limits) {
    if (!(await allowRequest(headers, limit, hit))) retryAfter = Math.max(retryAfter, limit.windowSeconds);
  }
  return { ok: retryAfter === 0, retryAfter };
}

/**
 * Counts one request against the limit. Returns true while allowed.
 * Fails open: if the counter itself errors, the visitor is let through and the error is logged,
 * because blocking a real customer is worse than letting one extra request in.
 */
export async function allowRequest(headers: Headers, limit: Limit, hit: Hit = dataApiHit): Promise<boolean> {
  const bucket = bucketFor(limit.scope, clientAddress(headers));
  try {
    return await hit(bucket, limit);
  } catch (error) {
    console.error("rate limit check failed; allowing request", { scope: limit.scope, error: (error as Error).message });
    return true;
  }
}
