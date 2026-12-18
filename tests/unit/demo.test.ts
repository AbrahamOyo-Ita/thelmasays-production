import { describe, expect, it } from "vitest";
import { demoAllowed } from "@/lib/demo";

describe("demo fallback (D-033)", () => {
  it("is allowed on preview and staging deployments", () => {
    expect(demoAllowed({})).toBe(true);
    expect(demoAllowed({ LIVE_SITE: "0" })).toBe(true);
  });
  it("is never allowed on the live site", () => {
    expect(demoAllowed({ LIVE_SITE: "1" })).toBe(false);
    expect(demoAllowed({ LIVE_SITE: "true" })).toBe(false);
  });
});
