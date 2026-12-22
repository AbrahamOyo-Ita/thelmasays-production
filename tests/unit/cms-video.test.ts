import { describe, expect, it } from "vitest";
import { embedSrc, parseVideoUrl } from "@/domain/cms/video-url";
import { findUsage } from "@/domain/cms/usage";
import { settingsSpecs } from "@/domain/cms/pages";

describe("WEB-015 video link parser", () => {
  it.each([
    ["https://www.youtube.com/watch?v=RK5SynzkE00&si=yR1yT90_wANCPGjB", "RK5SynzkE00", "landscape"],
    ["youtube.com/watch?v=RK5SynzkE00", "RK5SynzkE00", "landscape"],
    ["https://youtu.be/RK5SynzkE00?si=abc", "RK5SynzkE00", "landscape"],
    ["https://m.youtube.com/watch?v=RK5SynzkE00", "RK5SynzkE00", "landscape"],
    ["https://www.youtube.com/embed/RK5SynzkE00", "RK5SynzkE00", "landscape"],
    ["https://www.youtube.com/live/RK5SynzkE00?feature=share", "RK5SynzkE00", "landscape"],
    ["https://www.youtube.com/shorts/aBcDeFgHiJk", "aBcDeFgHiJk", "portrait"],
  ])("YouTube %s", (url, id, orientation) => {
    expect(parseVideoUrl(url)).toMatchObject({ ok: true, provider: "youtube", id, orientation });
  });

  it("TikTok video links", () => {
    expect(parseVideoUrl("https://www.tiktok.com/@thelmasays/video/7312345678901234567?is_from_webapp=1")).toEqual({
      ok: true,
      provider: "tiktok",
      id: "7312345678901234567",
      url: "https://www.tiktok.com/@thelmasays/video/7312345678901234567",
      orientation: "portrait",
    });
    expect(parseVideoUrl("https://www.tiktok.com/embed/v2/7312345678901234567")).toMatchObject({ ok: true, id: "7312345678901234567" });
    expect(parseVideoUrl("https://vm.tiktok.com/ZMabc123/")).toMatchObject({ ok: false, reason: "needs_resolve", provider: "tiktok" });
  });

  it("Facebook video, watch and reel links", () => {
    expect(parseVideoUrl("https://www.facebook.com/thelmasays/videos/1234567890123456/")).toMatchObject({ ok: true, provider: "facebook", id: "1234567890123456", orientation: "landscape" });
    expect(parseVideoUrl("https://www.facebook.com/watch/?v=1234567890123456")).toMatchObject({ ok: true, id: "1234567890123456" });
    expect(parseVideoUrl("https://web.facebook.com/reel/987654321012345")).toMatchObject({ ok: true, id: "987654321012345", orientation: "portrait" });
    expect(parseVideoUrl("https://fb.watch/abcDEF123/")).toMatchObject({ ok: false, reason: "needs_resolve", provider: "facebook" });
    expect(parseVideoUrl("https://www.facebook.com/share/v/1AbCdEf/")).toMatchObject({ ok: false, reason: "needs_resolve" });
  });

  it("refuses other sites and broken links with a clear message", () => {
    for (const bad of ["https://vimeo.com/123", "https://evil.example/watch?v=RK5SynzkE00", "not a url at all", ""]) {
      expect(parseVideoUrl(bad)).toMatchObject({ ok: false });
    }
    expect(parseVideoUrl("https://www.youtube.com/watch?v=short")).toMatchObject({ ok: false, reason: "invalid" });
    expect(parseVideoUrl("https://www.youtube.com/@thelma")).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("YouTube plays from the no-cookie domain", () => {
    expect(embedSrc("youtube", "RK5SynzkE00", "")).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/RK5SynzkE00\?/);
    expect(embedSrc("facebook", "1", "https://www.facebook.com/watch/?v=1")).toContain(encodeURIComponent("https://www.facebook.com/watch/?v=1"));
  });
});

describe("WEB-015 where a media item is used", () => {
  const id = "0193f2aa-0000-7000-8000-00000000abcd";
  const doc = (title: string) => ({
    blocks: [
      { id: "work", type: "featured_work", label: "Featured work", title: "Rooms she has *held.*", items: [{ title, media: id }] },
      { id: "m", type: "media", media: "other" },
    ],
  });

  it("names page, section and item, and whether it is live or only in a draft", () => {
    const usage = findUsage(
      id,
      [
        { key: "home", title: "Home", live: doc("Friday Turnup"), liveSeo: {}, draft: doc("Friday Turnup"), draftSeo: { image: id } },
        { key: "about", title: "About", live: null, liveSeo: null, draft: doc("Keynote"), draftSeo: {} },
      ],
      settingsSpecs,
    );
    expect(usage).toEqual([
      { entryKey: "home", entryTitle: "Home", blockId: "work", section: "Featured work: Rooms she has held.", field: "Friday Turnup › Video or image", live: true, draft: true },
      { entryKey: "home", entryTitle: "Home", blockId: null, section: "Search and sharing", field: "Share image", live: false, draft: true },
      { entryKey: "about", entryTitle: "About", blockId: "work", section: "Featured work: Rooms she has held.", field: "Keynote › Video or image", live: false, draft: true },
    ]);
  });

  it("an item removed in the draft still shows as live", () => {
    const usage = findUsage(id, [{ key: "home", title: "Home", live: doc("A"), liveSeo: {}, draft: { blocks: [] }, draftSeo: {} }], settingsSpecs);
    expect(usage).toMatchObject([{ live: true, draft: false }]);
  });
});
