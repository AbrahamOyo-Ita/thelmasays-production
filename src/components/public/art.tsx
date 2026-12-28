import { existsSync } from "node:fs";
import { join } from "node:path";
import Image from "@/components/ui/image";
import { cn } from "@/lib/cn";
import type { Tint } from "@/content/demo";
import { AbstractArt } from "./abstract-art";
import { demoAllowed } from "@/lib/demo";

export { AbstractArt };

/**
 * Named slot for Thelma's portraits. Drop the file at /public/images/thelma/<name>.jpg and it replaces the
 * placeholder at the next build. Until then staging shows a quiet caption naming the slot (OPEN-QUESTIONS Q3);
 * the live site shows only the brand artwork, never a file path. `fallback` names another slot to use first
 * (for example her approved headshot), only where its alt text still describes that photo.
 */
export function PortraitSlot({
  name,
  alt,
  tint = "blush",
  variant = "arch",
  priority,
  sizes = "(min-width: 1024px) 40vw, 100vw",
  focus = "50% 22%",
  fallback,
  className,
}: {
  name: string;
  alt: string;
  tint?: Tint;
  variant?: "arch" | "orb" | "bands";
  priority?: boolean;
  sizes?: string;
  /** object-position: keeps the face in frame when the slot crops wide on phones. */
  focus?: string;
  fallback?: string;
  className?: string;
}) {
  const has = (slot: string) => existsSync(join(process.cwd(), "public", `/images/thelma/${slot}.jpg`));
  const slot = has(name) || !fallback || !has(fallback) ? name : fallback;
  const file = `/images/thelma/${slot}.jpg`;
  const exists = has(slot);
  if (exists) {
    return (
      <div className={cn("relative h-full w-full", className)}>
        <Image src={file} alt={alt} fill priority={priority} sizes={sizes} className="object-cover" style={{ objectPosition: focus }} />
      </div>
    );
  }
  return (
    <div className={cn("relative h-full w-full", className)}>
      <AbstractArt tint={tint} variant={variant} />
      {demoAllowed() && (
        <span className="absolute bottom-3 left-3 rounded-pill bg-white/85 px-2.5 py-1 text-micro text-grey-700 backdrop-blur">
          Portrait slot: {file}
        </span>
      )}
    </div>
  );
}
