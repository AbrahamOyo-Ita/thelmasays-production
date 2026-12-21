import { describe, expect, it } from "vitest";
import { blocksSchema, emptyBlock, liveBlocks, BLOCK_TYPES } from "@/domain/cms/blocks";

describe("page blocks (WEB-001)", () => {
  it("every empty block is a known type, and a filled hero passes", () => {
    for (const t of BLOCK_TYPES) expect(emptyBlock(t).type).toBe(t);
    expect(blocksSchema.safeParse([{ ...emptyBlock("hero"), title: "Partner with us" }]).success).toBe(true);
  });

  it("refuses script links, unknown types and testimonials without permission", () => {
    expect(blocksSchema.safeParse([{ type: "cta_band", title: "Go", body: "", ctaLabel: "Go", ctaHref: "javascript:alert(1)" }]).success).toBe(false);
    expect(blocksSchema.safeParse([{ type: "html", html: "<script>" }]).success).toBe(false);
    const t = { type: "testimonials", title: "", items: [{ quote: "Lovely", name: "Ada", role: "" }], permission: false };
    expect(blocksSchema.safeParse([t]).success).toBe(false);
    expect(blocksSchema.safeParse([{ ...t, permission: true }]).success).toBe(true);
  });

  it("the renderer skips blocks that do not match", () => {
    const out = liveBlocks([{ type: "hero", title: "Hi", eyebrow: "", intro: "", ctaLabel: "", ctaHref: "" }, { type: "media", image: { path: "../etc/passwd", alt: "x" }, caption: "" }, "x"]);
    expect(out.map((b) => b.type)).toEqual(["hero"]);
    expect(liveBlocks(null)).toEqual([]);
  });
});
