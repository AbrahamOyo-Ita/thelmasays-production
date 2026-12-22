/** Safe data passed from the media library to the lazy public video player. */

export type ResolvedVideo = {
  kind: "video";
  source: "youtube" | "tiktok" | "facebook" | "upload";
  title: string;
  externalId?: string;
  url?: string;
  src?: string;
  mime?: string;
  poster: string | null;
  orientation: "landscape" | "portrait" | "square";
  caption?: string | null;
};
