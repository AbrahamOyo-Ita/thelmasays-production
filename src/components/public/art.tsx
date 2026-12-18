import { existsSync } from "node:fs";
import { join } from "node:path";
import Image from "next/image";
import { cn } from "@/lib/cn";
import type { Tint } from "@/content/demo";
import { AbstractArt } from "./abstract-art";

export { AbstractArt };

/**
 * Named slot for Thelma's portraits. Drop the file at /public/images/thelma/<name>.jpg and it replaces the
 * placeholder at the next build. Until then a quiet caption names the slot (OPEN-QUESTIONS Q3).
 */
export function PortraitSlot({
  name,
  alt,
  tint = "blush",
  variant = "arch",
  priority,
  sizes = "(min-width: 1024px) 40vw, 100vw",
  focus = "50% 22%",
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
  className?: string;
}) {
  const file = `/images/thelma/${name}.jpg`;
  const exists = existsSync(join(process.cwd(), "public", file));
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
      <span className="absolute bottom-3 left-3 rounded-pill bg-white/85 px-2.5 py-1 text-micro text-grey-700 backdrop-blur">
        Portrait slot: {file}
      </span>
    </div>
  );
}
