import { describe, expect, it } from "vitest";
import { clip, parseBody, parseInline, plainText, readingMinutes, safeHref, slugify, wordCount } from "@/lib/article-body";
import { checkCover, COVER_PATH } from "@/lib/media-file";

describe("article body (D-045)", () => {
  it("parses headings, paragraphs, lists and quotes", () => {
    const b = parseBody("## Start\n\nOne line\nsame para.\n\n- a\n- b\n\n1. x\n2. y\n\n> quote\n\n### Sub");
    expect(b.map((x) => x.t)).toEqual(["h2", "p", "ul", "ol", "quote", "h3"]);
    expect(b[1]).toEqual({ t: "p", c: [{ t: "text", v: "One line same para." }] });
    expect(b[2]).toMatchObject({ t: "ul", items: [[{ t: "text", v: "a" }], [{ t: "text", v: "b" }]] });
  });

  it("parses bold, italic and safe links", () => {
    expect(parseInline("a **b** *c* [d](https://x.com)")).toEqual([
      { t: "text", v: "a " }, { t: "strong", c: [{ t: "text", v: "b" }] }, { t: "text", v: " " },
      { t: "em", c: [{ t: "text", v: "c" }] }, { t: "text", v: " " }, { t: "link", href: "https://x.com", c: [{ t: "text", v: "d" }] },
    ]);
  });

  it("never turns unsafe links or HTML into markup", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("http://plain.com")).toBeNull();
    expect(safeHref("/services/crystal-clean")).toBe("/services/crystal-clean");
    expect(parseInline("[x](javascript:alert(1))")).toEqual([{ t: "text", v: "[x](javascript:alert(1))" }]);
    expect(parseBody("<script>alert(1)</script>")).toEqual([{ t: "p", c: [{ t: "text", v: "<script>alert(1)</script>" }] }]);
  });

  it("counts words, reading time, clips and slugs", () => {
    expect(wordCount("## Hi\n\n**two** words")).toBe(3);
    expect(plainText("[a](https://x.com) *b*")).toBe("a b");
    expect(readingMinutes(10)).toBe(1);
    expect(readingMinutes(1100)).toBe(5);
    const long = "word ".repeat(60);
    expect(clip(long).length).toBeLessThan(160);
    expect(clip("short")).toBe("short");
    expect(slugify("How to Brief a Host, So It Runs On Time!")).toBe("how-to-brief-a-host-so-it-runs-on-time");
    expect(slugify("Café élan")).toBe("cafe-elan");
  });
});

describe("cover images", () => {
  it("accepts images by their bytes, refuses others", () => {
    expect(checkCover(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toMatchObject({ ok: true, ext: "jpg" });
    expect(checkCover(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toMatchObject({ ok: false });
    expect(checkCover(new Uint8Array(0))).toMatchObject({ ok: false });
    expect(checkCover(new Uint8Array(5 * 1024 * 1024).fill(0xff))).toMatchObject({ ok: false, message: expect.stringContaining("4 MB") });
  });

  it("only serves fixed cover paths", () => {
    expect(COVER_PATH.test("articles/0193f3a0-0000-7000-8000-000000000001.webp")).toBe(true);
    expect(COVER_PATH.test("receipts/0193f3a0-0000-7000-8000-000000000001.jpg")).toBe(false);
    expect(COVER_PATH.test("articles/../x.jpg")).toBe(false);
  });
});
