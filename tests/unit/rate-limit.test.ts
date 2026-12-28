import { beforeEach, describe, expect, it } from "vitest";
import { bucketFor, clientAddress, limitsFor, memoryHit, resetMemoryLimits } from "@/lib/rate-limit";

const h = (init: Record<string, string> = {}) => new Headers(init);

describe("SEC-09 rate limits", () => {
  beforeEach(() => resetMemoryLimits());

  it("applies the PRD limits to public form APIs and public server actions: 5 a minute and 20 an hour", () => {
    expect(limitsFor("POST", "/api/jobs/apply", h())).toEqual([
      { scope: "/api/jobs/apply:60", max: 5, windowSeconds: 60 },
      { scope: "/api/jobs/apply:3600", max: 20, windowSeconds: 3600 },
    ]);
    expect(limitsFor("POST", "/api/tickets/orders", h())).toHaveLength(2);
    expect(limitsFor("POST", "/services/crystal-clean/request", h({ "next-action": "abc" }))[0]).toMatchObject({
      scope: "action:/services/crystal-clean/request:60",
    });
    expect(limitsFor("POST", "/account/sign-in", h({ "next-action": "abc" }))).toHaveLength(2);
  });

  it("never limits webhooks, cron, staff check-in, admin or reads", () => {
    expect(limitsFor("POST", "/api/webhooks/paystack", h())).toEqual([]);
    expect(limitsFor("POST", "/api/cron/notifications", h())).toEqual([]);
    expect(limitsFor("POST", "/api/tickets/check-in", h())).toEqual([]);
    expect(limitsFor("POST", "/admin/enquiries", h({ "next-action": "abc" }))).toEqual([]);
    expect(limitsFor("GET", "/api/jobs/apply", h())).toEqual([]);
    expect(limitsFor("POST", "/contact", h())).toEqual([]);
  });

  it("reads the client address from the edge headers", () => {
    expect(clientAddress(h({ "x-real-ip": "203.0.113.7" }))).toBe("203.0.113.7");
    expect(clientAddress(h({ "x-forwarded-for": "198.51.100.1, 10.0.0.1" }))).toBe("198.51.100.1");
    expect(clientAddress(h())).toBe("unknown");
  });

  it("stores only a hash, separate per scope", () => {
    const a = bucketFor("/api/jobs/apply", "203.0.113.7");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toContain("203");
    expect(bucketFor("/api/tickets/orders", "203.0.113.7")).not.toBe(a);
  });

  it("in-memory fallback allows up to the maximum per window, then resets next window", () => {
    const limit = { scope: "t", max: 2, windowSeconds: 60 };
    const t = 1_800_000_000_000;
    expect(memoryHit("b", limit, t)).toBe(true);
    expect(memoryHit("b", limit, t + 1)).toBe(true);
    expect(memoryHit("b", limit, t + 2)).toBe(false);
    expect(memoryHit("b", limit, t + 60_000)).toBe(true);
  });
});
