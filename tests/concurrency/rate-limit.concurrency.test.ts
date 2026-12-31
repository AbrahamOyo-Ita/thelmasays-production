import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { withTx } from "@/lib/db/server";
import { allowRequest, allowRequestAll, type Hit } from "@/lib/rate-limit-server";

/**
 * The same counter the Data API wrapper reaches (D-081), called over SQL as the service role. CI has Postgres but no
 * Data API, so this proves the counting itself; tests/unit/rate-limit-server.test.ts covers the HTTP call.
 */
const sqlHit: Hit = (bucket, limit) =>
  withTx({ kind: "service" }, async (tx) => {
    const { rows } = await tx.query<{ ok: boolean }>("select public.rate_limit_hit($1, $2, $3) as ok", [
      bucket,
      limit.windowSeconds,
      limit.max,
    ]);
    return rows[0]?.ok ?? true;
  });

/** SEC-09: the database counter holds under a burst. Exactly `max` parallel requests get through, never more. */
describe("SEC-09 rate limit under concurrency", () => {
  it("lets exactly the maximum through when 40 requests arrive at once", async () => {
    const headers = new Headers({ "x-real-ip": `198.51.100.${Math.floor(Math.random() * 250)}` });
    const limit = { scope: `test:${randomUUID()}`, max: 15, windowSeconds: 3600 };
    const results = await Promise.all(Array.from({ length: 40 }, () => allowRequest(headers, limit, sqlHit)));
    expect(results.filter(Boolean)).toHaveLength(15);
  });

  it("keeps separate clients separate", async () => {
    const limit = { scope: `test:${randomUUID()}`, max: 1, windowSeconds: 3600 };
    expect(await allowRequest(new Headers({ "x-real-ip": "203.0.113.1" }), limit, sqlHit)).toBe(true);
    expect(await allowRequest(new Headers({ "x-real-ip": "203.0.113.2" }), limit, sqlHit)).toBe(true);
    expect(await allowRequest(new Headers({ "x-real-ip": "203.0.113.1" }), limit, sqlHit)).toBe(false);
  });
});

describe("SEC-09 both windows", () => {
  it("blocks when either window is full and reports the longer wait", async () => {
    const headers = new Headers({ "x-real-ip": "192.0.2.77" });
    const scope = `test:${randomUUID()}`;
    const limits = [
      { scope: `${scope}:60`, max: 5, windowSeconds: 60 },
      { scope: `${scope}:3600`, max: 3, windowSeconds: 3600 },
    ];
    for (let i = 0; i < 3; i++) expect((await allowRequestAll(headers, limits, sqlHit)).ok).toBe(true);
    expect(await allowRequestAll(headers, limits, sqlHit)).toEqual({ ok: false, retryAfter: 3600 });
  });
});
