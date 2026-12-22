import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultPages, defaultSeo } from "@/content/cms-defaults";
import { mergeSeo } from "@/lib/cms-metadata";
import { checkUpload, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from "@/domain/cms/service";

describe("WEB-007 metadata falls back field by field", () => {
  it("uses the CMS value when set and the code default when blank", () => {
    expect(mergeSeo("about", { title: "Meet Thelma", description: "" })).toMatchObject({ title: "Meet Thelma", description: defaultSeo.about.description });
    expect(mergeSeo("about", { title: "   ", description: "Short and true." })).toMatchObject({ title: defaultSeo.about.title, description: "Short and true." });
    expect(mergeSeo("about", {})).toMatchObject({ title: defaultSeo.about.title, description: defaultSeo.about.description });
  });
});

describe("WEB-010 upload validation", () => {
  it("accepts supported images and videos within their limits", () => {
    expect(checkUpload({ kind: "image", mime: "image/jpeg", bytes: 2_000_000 })).toBeNull();
    expect(checkUpload({ kind: "image", mime: "image/avif", bytes: MAX_IMAGE_BYTES })).toBeNull();
    expect(checkUpload({ kind: "video", mime: "video/mp4", bytes: MAX_VIDEO_BYTES })).toBeNull();
  });

  it("refuses the wrong type, a type that does not match the kind, empty and oversized files", () => {
    expect(checkUpload({ kind: "image", mime: "image/gif", bytes: 1000 })).toMatch(/JPEG|PNG/);
    expect(checkUpload({ kind: "image", mime: "video/mp4", bytes: 1000 })).not.toBeNull();
    expect(checkUpload({ kind: "video", mime: "video/quicktime", bytes: 1000 })).toMatch(/MP4|WebM/);
    expect(checkUpload({ kind: "image", mime: "image/png", bytes: 0 })).not.toBeNull();
    expect(checkUpload({ kind: "image", mime: "image/png", bytes: MAX_IMAGE_BYTES + 1 })).toMatch(/15 MB/);
    expect(checkUpload({ kind: "video", mime: "video/webm", bytes: MAX_VIDEO_BYTES + 1 })).toMatch(/200 MB/);
  });
});

describe("WEB-014 public loader", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns the built-in page when DATABASE_URL is missing", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { loadPage } = await import("@/domain/cms/public");
    const page = await loadPage("home");
    expect(page.doc.blocks.map((b) => b.id)).toEqual(defaultPages.home.blocks.map((b) => b.id));
  });
});
