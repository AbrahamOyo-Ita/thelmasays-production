import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { formatMetric, periodFor } = await import("@/domain/rpt/reports");

describe("report periods use Lagos days", () => {
  const now = new Date("2026-12-19T23:30:00Z"); // 20 Dec, 00:30 in Lagos
  it("this month starts at Lagos midnight on the 1st and runs to the end of today", () => {
    const p = periodFor("month", now);
    expect(p.from.toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(p.to.toISOString()).toBe("2026-12-20T23:00:00.000Z");
  });
  it("last month is the whole previous month; unknown keys fall back to 30 days", () => {
    const p = periodFor("last-month", now);
    expect([p.from.toISOString(), p.to.toISOString()]).toEqual(["2026-10-31T23:00:00.000Z", "2026-11-30T23:00:00.000Z"]);
    expect(periodFor("bogus", now).key).toBe("30d");
    expect((periodFor("30d", now).to.getTime() - periodFor("30d", now).from.getTime()) / 86_400_000).toBe(30);
  });
});

describe("metric formatting", () => {
  it("formats each unit", () => {
    expect(formatMetric("kobo", "2500000")).toBe("₦25,000");
    expect(formatMetric("count", "1234")).toBe("1,234");
    expect(formatMetric("percent", "33.3")).toBe("33.3%");
    expect(formatMetric("minutes", "45")).toBe("45 min");
    expect(formatMetric("minutes", "125")).toBe("2 h 5 min");
    expect(formatMetric("minutes", "2880")).toBe("2 days");
    expect(formatMetric("minutes", null)).toBe("No data yet");
  });
});
