import { describe, expect, it } from "vitest";
import { blockSchema, liveBlocks } from "@/domain/cms/blocks";
import { checkMediaUpload } from "@/domain/cms/media-upload-check";
import { embedSrc, parseVideoUrl } from "@/domain/cms/video-url";

describe("CMS video and media validation", () => {
  it("normalises supported links and refuses other hosts", () => {
    expect(parseVideoUrl("https://www.youtube.com/shorts/RK5SynzkE00")).toMatchObject({ ok: true, provider: "youtube", id: "RK5SynzkE00", orientation: "portrait" });
    expect(parseVideoUrl("https://www.tiktok.com/@creator/video/7484012345678901234")).toMatchObject({ ok: true, provider: "tiktok", orientation: "portrait" });
    expect(parseVideoUrl("https://www.facebook.com/reel/123456789012345")).toMatchObject({ ok: true, provider: "facebook", orientation: "portrait" });
    expect(parseVideoUrl("https://example.com/watch?v=RK5SynzkE00")).toMatchObject({ ok: false, reason: "unsupported" });
    expect(embedSrc("youtube", "RK5SynzkE00", "")).toContain("youtube-nocookie.com/embed/RK5SynzkE00");
  });

  it("checks file type and size before upload", () => {
    expect(checkMediaUpload({ kind: "video", mime: "video/mp4", bytes: 200 * 1024 * 1024 })).toBeNull();
    expect(checkMediaUpload({ kind: "video", mime: "video/mp4", bytes: 200 * 1024 * 1024 + 1 })).toMatch(/200 MB/);
    expect(checkMediaUpload({ kind: "image", mime: "image/svg+xml", bytes: 100 })).toMatch(/JPG/);
    expect(checkMediaUpload({ kind: "image", mime: "image/jpeg", bytes: 0 })).toMatch(/empty/);
  });

  it("accepts only typed video blocks with a media ID", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(blockSchema.safeParse({ type: "video", mediaId: id, title: "" }).success).toBe(true);
    expect(blockSchema.safeParse({ type: "video", mediaId: "bad", title: "" }).success).toBe(false);
    expect(liveBlocks([{ type: "video", mediaId: id, title: "" }, { type: "video", mediaId: "bad", title: "" }])).toHaveLength(1);
  });
});
