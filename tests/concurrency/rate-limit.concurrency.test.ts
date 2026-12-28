import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { allowRequest } from "@/lib/rate-limit-server";

/** SEC-09: the database counter holds under a burst. Exactly `max` parallel requests get through, never more. */
describe("SEC-09 rate limit under concurrency", () => {
  it("lets exactly the maximum through when 40 requests arrive at once", async () => {
    const headers = new Headers({ "x-real-ip": `198.51.100.${Math.floor(Math.random() * 250)}` });
    const limit = { scope: `test:${randomUUID()}`, max: 15, windowSeconds: 3600 };
    const results = await Promise.all(Array.from({ length: 40 }, () => allowRequest(headers, limit)));
    expect(results.filter(Boolean)).toHaveLength(15);
  });

  it("keeps separate clients separate", async () => {
    const limit = { scope: `test:${randomUUID()}`, max: 1, windowSeconds: 3600 };
    expect(await allowRequest(new Headers({ "x-real-ip": "203.0.113.1" }), limit)).toBe(true);
    expect(await allowRequest(new Headers({ "x-real-ip": "203.0.113.2" }), limit)).toBe(true);
    expect(await allowRequest(new Headers({ "x-real-ip": "203.0.113.1" }), limit)).toBe(false);
  });
});

describe("SEC-09 both windows", () => {
  it("blocks when either window is full and reports the longer wait", async () => {
    const { allowRequestAll } = await import("@/lib/rate-limit-server");
    const headers = new Headers({ "x-real-ip": "192.0.2.77" });
    const scope = `test:${randomUUID()}`;
    const limits = [
      { scope: `${scope}:60`, max: 5, windowSeconds: 60 },
      { scope: `${scope}:3600`, max: 3, windowSeconds: 3600 },
    ];
    for (let i = 0; i < 3; i++) expect((await allowRequestAll(headers, limits)).ok).toBe(true);
    expect(await allowRequestAll(headers, limits)).toEqual({ ok: false, retryAfter: 3600 });
  });
});
