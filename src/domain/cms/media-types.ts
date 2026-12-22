/** Render-ready media, shared by server renderers and the client video player. */

export type Orientation = "landscape" | "portrait" | "square";

export type ResolvedImage = {
  kind: "image";
  src: string;
  alt: string;
  width: number | null;
  height: number | null;
  focus?: string;
  caption?: string | null;
  credit?: string | null;
};

export type ResolvedVideo = {
  kind: "video";
  source: "youtube" | "tiktok" | "facebook" | "upload";
  title: string;
  externalId?: string;
  url?: string;
  src?: string;
  mime?: string;
  poster: string | null;
  orientation: Orientation;
  caption?: string | null;
};

export type ResolvedMedia = ResolvedImage | ResolvedVideo;
export type MediaMap = Record<string, ResolvedMedia>;

/** Library row as the admin sees it. */
export type MediaItem = {
  id: string;
  kind: "image" | "video";
  source: "upload" | "youtube" | "tiktok" | "facebook";
  status: "pending" | "ready" | "archived";
  title: string;
  altText: string | null;
  caption: string | null;
  credit: string | null;
  storagePath: string | null;
  mimeType: string | null;
  bytes: number | null;
  width: number | null;
  height: number | null;
  externalId: string | null;
  externalUrl: string | null;
  orientation: Orientation;
  posterId: string | null;
  createdAt: string;
  /** Resolved preview for the admin (image src, video poster). */
  preview: ResolvedMedia;
  usage: { live: number; draft: number };
};

/** What the editor shows for each media reference in a document: library items and built-in assets. */
export type MediaInfo = { title: string; kind: "image" | "video"; source: string; preview: ResolvedMedia | null; builtin?: boolean };
export type MediaIndex = Record<string, MediaInfo>;
