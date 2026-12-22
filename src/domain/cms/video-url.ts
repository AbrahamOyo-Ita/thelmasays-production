/**
 * WEB-015: recognise a pasted YouTube, TikTok or Facebook video link.
 * Returns the provider, the video id and a canonical URL, or a reason it was refused.
 * Pure: short links that need a redirect lookup are flagged so the server can resolve them first.
 */

export type VideoProvider = "youtube" | "tiktok" | "facebook";
export type Orientation = "landscape" | "portrait" | "square";

export type ParsedVideo =
  | { ok: true; provider: VideoProvider; id: string; url: string; orientation: Orientation }
  | { ok: false; reason: "unsupported" | "invalid"; message: string }
  | { ok: false; reason: "needs_resolve"; provider: VideoProvider; url: string };

export const SHORT_LINK_HOSTS = ["vm.tiktok.com", "vt.tiktok.com", "fb.watch"] as const;

const SUPPORTED = "Paste a YouTube, TikTok or Facebook video link.";

function toUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

function host(u: URL): string {
  return u.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.|web\.)/, "");
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

export function parseVideoUrl(input: string): ParsedVideo {
  const u = toUrl(input);
  if (!u) return { ok: false, reason: "invalid", message: SUPPORTED };
  const h = host(u);
  const segs = u.pathname.split("/").filter(Boolean);

  // YouTube: watch?v=, youtu.be/<id>, /shorts/<id>, /embed/<id>, /live/<id>, music.youtube.com
  if (h === "youtube.com" || h === "music.youtube.com" || h === "youtube-nocookie.com" || h === "youtu.be") {
    let id: string | null = null;
    let orientation: Orientation = "landscape";
    if (h === "youtu.be") id = segs[0] ?? null;
    else if (segs[0] === "watch") id = u.searchParams.get("v");
    else if (segs[0] === "shorts") {
      id = segs[1] ?? null;
      orientation = "portrait";
    } else if (segs[0] === "embed" || segs[0] === "live" || segs[0] === "v") id = segs[1] ?? null;
    if (!id || !YT_ID.test(id)) return { ok: false, reason: "invalid", message: "That YouTube link has no video in it. Copy the link from the Share button." };
    const url = orientation === "portrait" ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
    return { ok: true, provider: "youtube", id, url, orientation };
  }

  // TikTok: tiktok.com/@user/video/<id>, /embed/v2/<id>, /player/v1/<id>; short links need a redirect lookup.
  if (h === "tiktok.com") {
    const vi = segs.indexOf("video");
    const id = vi >= 0 ? segs[vi + 1] : segs[0] === "embed" ? segs.at(-1) : segs[0] === "player" ? segs[2] : undefined;
    if (!id || !/^\d{8,25}$/.test(id)) return { ok: false, reason: "invalid", message: "That TikTok link has no video in it. Open the video and use Share, then Copy link." };
    const user = segs[0]?.startsWith("@") ? segs[0] : "@";
    return { ok: true, provider: "tiktok", id, url: `https://www.tiktok.com/${user}/video/${id}`, orientation: "portrait" };
  }
  if (h === "vm.tiktok.com" || h === "vt.tiktok.com") return { ok: false, reason: "needs_resolve", provider: "tiktok", url: u.toString() };

  // Facebook: /<page>/videos/<id>, /watch/?v=<id>, /reel/<id>, /video.php?v=<id>, /share/v/<x> and fb.watch (redirects)
  if (h === "facebook.com" || h === "fb.com") {
    let id: string | undefined;
    let orientation: Orientation = "landscape";
    const vi = segs.indexOf("videos");
    if (vi >= 0) id = segs.slice(vi + 1).find((s) => /^\d{6,25}$/.test(s));
    else if (segs[0] === "watch" || segs[0] === "video.php") id = u.searchParams.get("v") ?? undefined;
    else if (segs[0] === "reel" || segs[0] === "reels") {
      id = segs[1];
      orientation = "portrait";
    } else if (segs[0] === "share") return { ok: false, reason: "needs_resolve", provider: "facebook", url: u.toString() };
    if (!id || !/^\d{6,25}$/.test(id)) return { ok: false, reason: "invalid", message: "That Facebook link has no video in it. Open the video, then copy the link from Share." };
    const url = orientation === "portrait" ? `https://www.facebook.com/reel/${id}` : `https://www.facebook.com/watch/?v=${id}`;
    return { ok: true, provider: "facebook", id, url, orientation };
  }
  if (h === "fb.watch") return { ok: false, reason: "needs_resolve", provider: "facebook", url: u.toString() };

  return { ok: false, reason: "unsupported", message: SUPPORTED };
}

/** Player URL for the iframe, loaded only after the visitor presses play. */
export function embedSrc(provider: VideoProvider, id: string, url: string, autoplay = true): string {
  switch (provider) {
    case "youtube":
      return `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1${autoplay ? "&autoplay=1" : ""}`;
    case "tiktok":
      return `https://www.tiktok.com/player/v1/${id}?rel=0&music_info=0&description=0${autoplay ? "&autoplay=1" : ""}`;
    case "facebook":
      return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false${autoplay ? "&autoplay=true" : ""}`;
  }
}

export function providerLabel(p: VideoProvider | "upload"): string {
  return { youtube: "YouTube", tiktok: "TikTok", facebook: "Facebook", upload: "Uploaded" }[p];
}

/** YouTube is the only provider with a stable public thumbnail URL. */
export function providerPoster(provider: VideoProvider, id: string): string | null {
  return provider === "youtube" ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
