import type { SiteSettings } from "./pages";

/** WEB-013: is the announcement banner showing at `now`? Times are stored as ISO with offset (Lagos). */
export function bannerActive(s: Pick<SiteSettings, "bannerOn" | "bannerText" | "bannerStarts" | "bannerEnds">, now: Date): boolean {
  if (!s.bannerOn || !s.bannerText) return false;
  if (s.bannerStarts && now < new Date(s.bannerStarts)) return false;
  if (s.bannerEnds && now >= new Date(s.bannerEnds)) return false;
  return true;
}

/** Seconds until the banner next appears or disappears, so a static page can revalidate at the boundary. */
export function bannerNextChange(s: Pick<SiteSettings, "bannerOn" | "bannerStarts" | "bannerEnds">, now: Date): number | null {
  if (!s.bannerOn) return null;
  const times = [s.bannerStarts, s.bannerEnds].filter(Boolean).map((t) => new Date(t).getTime()).filter((t) => t > now.getTime());
  if (!times.length) return null;
  return Math.max(60, Math.ceil((Math.min(...times) - now.getTime()) / 1000));
}
