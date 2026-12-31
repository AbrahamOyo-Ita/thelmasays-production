import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { resetMemoryLimits } from "@/lib/rate-limit";
import { allowRequest, allowRequestAll, dataApiHit } from "@/lib/rate-limit-server";

const limit = { scope: "/api/jobs/apply:60", max: 2, windowSeconds: 60 };
const headers = new Headers({ "x-real-ip": "203.0.113.9" });

/** D-081: the proxy counts through the Supabase Data API, because the edge cannot open a Postgres connection. */
describe("rate limit counter over the Data API", () => {
  beforeEach(() => resetMemoryLimits());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("calls public.rate_limit_hit with the service role and a hashed bucket", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co/");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    const fetchMock = vi.fn(async () => new Response("true", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await allowRequest(headers, limit)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://example.supabase.co/rest/v1/rpc/rate_limit_hit");
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer service-key");
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({ p_bucket: expect.stringMatching(/^[0-9a-f]{64}$/), p_window_seconds: 60, p_max: 2 });
    expect(String(init.body)).not.toContain("203.0.113.9");
  });

  it("blocks when the counter says the window is full", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("false", { status: 200 })));
    expect(await allowRequestAll(headers, [limit, { ...limit, windowSeconds: 3600 }])).toEqual({ ok: false, retryAfter: 3600 });
  });

  it("fails open and logs when the counter errors", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await allowRequest(headers, limit)).toBe(true);
    expect(log).toHaveBeenCalledOnce();
  });

  it("uses the memory counter without Supabase, and never calls out", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const bucket = "a".repeat(64);
    expect(await dataApiHit(bucket, limit)).toBe(true);
    expect(await dataApiHit(bucket, limit)).toBe(true);
    expect(await dataApiHit(bucket, limit)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
