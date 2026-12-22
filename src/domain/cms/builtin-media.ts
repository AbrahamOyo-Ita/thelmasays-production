/**
 * Site assets that ship with the code, so default pages can show an image or video before anything is in the
 * library. Referenced as "builtin:<key>". Editors replace them with library items.
 */
export type BuiltinMedia =
  | { kind: "image"; title: string; src: string; alt: string; width: number; height: number; focus?: string }
  | { kind: "video"; title: string; provider: "youtube"; id: string; url: string; orientation: "landscape" | "portrait" };

export const builtinMedia: Record<string, BuiltinMedia> = {
  "hero-portrait": { kind: "image", title: "Hero portrait", src: "/images/thelma/hero.jpg", alt: "Portrait of Thelma Benson", width: 554, height: 554, focus: "50% 22%" },
  "about-1": { kind: "image", title: "About portrait", src: "/images/thelma/about-1.jpg", alt: "Portrait of Thelma Benson", width: 1200, height: 1500, focus: "50% 22%" },
  "about-2": { kind: "image", title: "On stage", src: "/images/thelma/about-2.jpg", alt: "Thelma Benson speaking on stage", width: 1920, height: 1080 },
  "friday-turnup": { kind: "video", title: "Friday Turnup with Thelma Benson on Unical Radio International", provider: "youtube", id: "RK5SynzkE00", url: "https://www.youtube.com/watch?v=RK5SynzkE00", orientation: "landscape" },
};

export function builtinKey(ref: string): string | null {
  return ref.startsWith("builtin:") ? ref.slice(8) : null;
}
