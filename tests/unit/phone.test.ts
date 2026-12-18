import { describe, expect, it } from "vitest";
import { formatNgPhone, normalizeNgPhone } from "@/lib/phone";

const ok: [string, string][] = [
  ["08031234567", "+2348031234567"],
  ["0803 123 4567", "+2348031234567"],
  ["0803-123-4567", "+2348031234567"],
  ["+234 803 123 4567", "+2348031234567"],
  ["+2348031234567", "+2348031234567"],
  ["2348031234567", "+2348031234567"],
  ["234 0803 123 4567", "+2348031234567"],
  ["8031234567", "+2348031234567"],
  ["07012345678", "+2347012345678"],
  ["09012345678", "+2349012345678"],
  ["08123456789", "+2348123456789"],
  ["(0803) 123 4567", "+2348031234567"],
  ["+44 7700 900123", "+447700900123"],
];
const bad = ["0803123456", "080312345678", "06031234567", "hello", "0803abc4567", "+1 2"];

describe("normalizeNgPhone", () => {
  it.each(ok)("%s -> %s", (input, e164) => {
    expect(normalizeNgPhone(input)).toEqual({ ok: true, e164 });
  });
  it.each(bad)("rejects %s", (input) => {
    expect(normalizeNgPhone(input).ok).toBe(false);
  });
  it("flags empty input separately", () => {
    expect(normalizeNgPhone("   ")).toEqual({ ok: false, reason: "EMPTY" });
  });
  it("formats E.164 for display", () => {
    expect(formatNgPhone("+2348031234567")).toBe("0803 123 4567");
  });
});
