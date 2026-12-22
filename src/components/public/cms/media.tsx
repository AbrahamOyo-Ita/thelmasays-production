import Image from "next/image";
import { cn } from "@/lib/cn";
import type { Tint } from "@/content/demo";
import type { MediaMap, ResolvedMedia } from "@/domain/cms/media-types";
import { AbstractArt } from "../abstract-art";
import { VideoPlayer } from "./video-player";

type Variant = "arch" | "orb" | "bands";

export function pick(media: MediaMap, ref: string | null | undefined): ResolvedMedia | null {
  return ref ? (media[ref] ?? null) : null;
}

/**
 * Fills its (relative, sized) parent with an image, or with brand artwork when no image is set.
 * Images go through next/image: AVIF or WebP at responsive sizes (WEB-010).
 */
export function CmsImage({
  media,
  tint = "pink",
  variant = "arch",
  sizes = "(min-width: 1024px) 50vw, 100vw",
  priority,
  className,
}: {
  media: ResolvedMedia | null;
  tint?: Tint;
  variant?: Variant;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (media?.kind === "image") {
    return (
      <div className={cn("relative h-full w-full", className)}>
        <Image src={media.src} alt={media.alt} fill priority={priority} sizes={sizes} className="object-cover" style={media.focus ? { objectPosition: media.focus } : undefined} />
      </div>
    );
  }
  return <AbstractArt tint={tint} variant={variant} className={className} />;
}

/**
 * Image, video or artwork. Videos keep their own shape (16:9, 9:16 or square) unless `fill` is set.
 * `frame` classes apply to images and artwork, which need a sized box.
 */
export function CmsMedia({
  media,
  tint,
  variant,
  sizes,
  frame,
  videoTitle,
  fillVideo,
  ratio,
}: {
  media: ResolvedMedia | null;
  tint?: Tint;
  variant?: Variant;
  sizes?: string;
  frame: string;
  videoTitle?: string;
  fillVideo?: boolean;
  /** Width over height for images, when the frame class does not set a shape. */
  ratio?: number;
}) {
  if (media?.kind === "video") {
    return <VideoPlayer video={media} title={videoTitle} fill={fillVideo} className={cn("rounded-media", fillVideo && frame)} />;
  }
  return (
    <div data-image-reveal className={cn("overflow-hidden rounded-media", frame)} style={ratio ? { aspectRatio: String(ratio) } : undefined}>
      <CmsImage media={media} tint={tint} variant={variant} sizes={sizes} />
    </div>
  );
}
