import { describe, expect, it } from "vitest";
import { contrast, parseColorTokens } from "./contrast.mjs";

describe("contrast", () => {
  it("black on white is 21:1", () => expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5));
  it("same colour is 1:1", () => expect(contrast("#6d1a33", "#6d1a33")).toBe(1));
  it("pink-500 on white fails normal text but passes large", () => {
    const r = contrast("#e05a8a", "#ffffff");
    expect(r).toBeLessThan(4.5);
    expect(r).toBeGreaterThanOrEqual(3);
  });
  it("parses tokens", () => {
    expect(parseColorTokens("--color-a-1: #fff; --color-b: #123456;")).toEqual({ "a-1": "#fff", b: "#123456" });
  });
});
