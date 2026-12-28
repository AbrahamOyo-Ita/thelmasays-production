import { describe, expect, it } from "vitest";
import { ClientErrorReport, frames, scrub } from "@/lib/error-report";

describe("error reports carry no personal data", () => {
  it("scrubs emails, phone numbers, long numbers, URL queries and tokens", () => {
    const out = scrub("Failed for ada.obi@example.com on +234 801 234 5678, invoice 20261228000123 at /pay/INV?token=abc&x=1 key eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(out).not.toMatch(/ada\.obi|example\.com|801|5678|20261228000123|token=abc|eyJhbGci/);
    expect(out).toContain("[email]");
    expect(out).toContain("?[query]");
  });

  it("keeps only file:line:col locations from a stack", () => {
    const stack = "TypeError: x is undefined\n    at Foo (http://localhost:3200/_next/static/chunks/abc.js:1:4407)\n    at https://thelmasays.com/_next/static/chunks/def.js:2:10\n    at <anonymous>";
    expect(frames(stack)).toEqual(["/_next/static/chunks/abc.js:1:4407", "/_next/static/chunks/def.js:2:10"]);
  });

  it("accepts a well-formed report and refuses an oversized one", () => {
    const ok = { kind: "error", name: "TypeError", message: "x", frames: [], path: "/about" };
    expect(ClientErrorReport.safeParse(ok).success).toBe(true);
    expect(ClientErrorReport.safeParse({ ...ok, message: "m".repeat(501) }).success).toBe(false);
  });
});
