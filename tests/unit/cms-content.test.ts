import { describe, expect, it } from "vitest";
import { defaultPages, defaultSettings } from "@/content/cms-defaults";
import { blocks, blockTypes } from "@/domain/cms/blocks";
import { mediaInPage, pageKeys, readPage, sectionNumbers, settingsSchema, validatePage } from "@/domain/cms/pages";
import { emphasisParts, isSafeHref, parseRichText } from "@/domain/cms/text";
import { bannerActive, bannerNextChange } from "@/domain/cms/banner";

describe("WEB-001 default documents", () => {
  it.each(pageKeys)("%s default passes its own template", (key) => {
    const r = validatePage(key, defaultPages[key]);
    expect(r.ok ? [] : r.issues).toEqual([]);
  });

  it("site settings default is valid", () => {
    expect(settingsSchema.safeParse(defaultSettings).success).toBe(true);
  });

  it("every block type can be created from its own defaults", () => {
    for (const t of blockTypes) {
      const created = { id: "x", type: t, ...blocks[t].create() };
      const r = blocks[t].schema.safeParse(created);
      // Some create() values intentionally start empty (lists with min 1 the editor fills): only shape matters here.
      if (!r.success) expect(r.error.issues.every((i) => i.code === "too_small"), `${t}: ${JSON.stringify(r.error.issues)}`).toBe(true);
    }
  });

  it("home keeps the hero headline on two lines", () => {
    const hero = defaultPages.home.blocks[0];
    expect(hero?.type === "hero" && hero.lines).toEqual(["When Thelma", "says it, it gets *done.*"]);
  });
});

describe("WEB-001 validation and safe reading", () => {
  it("refuses blocks a page does not allow", () => {
    const r = validatePage("contact", { blocks: [...defaultPages.contact.blocks, { ...defaultPages.home.blocks[0] }] });
    expect(r.ok).toBe(false);
  });

  it("refuses a page without its required block", () => {
    const r = validatePage("about", { blocks: defaultPages.about.blocks.filter((b) => b.type !== "page_hero") });
    expect(r.ok).toBe(false);
  });

  it("a hidden required block does not count", () => {
    const r = validatePage("about", { blocks: defaultPages.about.blocks.map((b) => (b.type === "page_hero" ? { ...b, hidden: true } : b)) });
    expect(r.ok).toBe(false);
  });

  it("allows only one visible title section (one H1)", () => {
    const hero = defaultPages.about.blocks[0]!;
    expect(validatePage("about", { blocks: [...defaultPages.about.blocks, { ...hero, id: "hero-2" }] }).ok).toBe(false);
    expect(validatePage("about", { blocks: [...defaultPages.about.blocks, { ...hero, id: "hero-2", hidden: true }] }).ok).toBe(true);
  });

  it("refuses javascript: links", () => {
    const bad = structuredClone(defaultPages.home);
    const hero = bad.blocks[0] as { primary: { href: string } };
    hero.primary.href = "javascript:alert(1)";
    expect(validatePage("home", bad).ok).toBe(false);
  });

  it("invalid stored block falls back to the default with the same id; unknown block is dropped", () => {
    const stored = { blocks: [{ id: "hero", type: "hero", lines: 42 }, { id: "zzz", type: "marquee_of_doom" }, ...defaultPages.home.blocks.slice(1)] };
    const issues: string[] = [];
    const out = readPage("home", stored, defaultPages.home, (m) => issues.push(m));
    expect(out.blocks[0]).toEqual(defaultPages.home.blocks[0]);
    expect(out.blocks.find((b) => b.id === "zzz")).toBeUndefined();
    expect(issues).toHaveLength(2);
  });

  it("garbage document renders the default page", () => {
    expect(readPage("home", "nope", defaultPages.home)).toBe(defaultPages.home);
  });

  it("numbers sections in order and skips hidden ones", () => {
    const doc = structuredClone(defaultPages.about);
    expect([...sectionNumbers(doc).values()]).toEqual(["01", "02", "03"]);
    (doc.blocks[2] as { hidden?: boolean }).hidden = true;
    expect(sectionNumbers(doc).get("career")).toBe("02");
  });

  it("collects media from nested list items and SEO", () => {
    const ids = mediaInPage(defaultPages.home, { image: "0193f2aa-0000-7000-8000-000000000001" });
    expect(ids).toContain("builtin:friday-turnup");
    expect(ids).toContain("builtin:hero-portrait");
    expect(ids).toContain("0193f2aa-0000-7000-8000-000000000001");
  });
});

describe("content text formats never produce HTML", () => {
  it("emphasis splits on stars", () => {
    expect(emphasisParts("says it, it gets *done.*")).toEqual(["says it, it gets ", { em: "done." }]);
    expect(emphasisParts("<b>hi</b>")).toEqual(["<b>hi</b>"]);
  });

  it("rich text parses headings, lists, bold, italic and safe links only", () => {
    const nodes = parseRichText("## Title\n\nHello **bold** and *it* [x](/about) [y](javascript:alert(1))\n\n- one\n- two");
    expect(nodes.map((n) => n.t)).toEqual(["h", "p", "ul"]);
    const p = nodes[1];
    const kinds = p?.t === "p" ? p.c.map((i) => i.t) : [];
    expect(kinds.slice(0, 6)).toEqual(["text", "strong", "text", "em", "text", "link"]);
    expect(kinds.filter((k) => k === "link")).toHaveLength(1);
    expect(JSON.stringify(nodes)).not.toContain("javascript:");
  });

  it("safe hrefs", () => {
    for (const ok of ["/about", "#top", "https://x.com/a", "mailto:a@b.c", "tel:+2348031234567"]) expect(isSafeHref(ok), ok).toBe(true);
    for (const bad of ["javascript:alert(1)", "//evil.com", "http://x.com", "data:text/html,1", "vbscript:x"]) expect(isSafeHref(bad), bad).toBe(false);
  });
});

describe("WEB-013 banner window", () => {
  const base = { bannerOn: true, bannerText: "Tickets open", bannerStarts: "2026-12-20T09:00:00+01:00", bannerEnds: "2026-12-24T00:00:00+01:00" };
  it("shows only inside the window", () => {
    expect(bannerActive(base, new Date("2026-12-20T07:59:00Z"))).toBe(false);
    expect(bannerActive(base, new Date("2026-12-20T08:00:00Z"))).toBe(true);
    expect(bannerActive(base, new Date("2026-12-23T23:00:00Z"))).toBe(false);
    expect(bannerActive({ ...base, bannerOn: false }, new Date("2026-12-21T00:00:00Z"))).toBe(false);
    expect(bannerActive({ ...base, bannerStarts: "", bannerEnds: "" }, new Date())).toBe(true);
  });
  it("reports the next boundary", () => {
    expect(bannerNextChange(base, new Date("2026-12-20T07:00:00Z"))).toBe(3600);
    expect(bannerNextChange(base, new Date("2026-12-30T00:00:00Z"))).toBeNull();
  });
  it("settings refuse an end before the start", () => {
    const r = settingsSchema.safeParse({ ...defaultSettings, ...base, bannerEnds: "2026-12-19T00:00:00+01:00" });
    expect(r.success).toBe(false);
  });
});
