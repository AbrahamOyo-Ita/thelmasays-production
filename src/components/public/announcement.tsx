import Link from "next/link";
import type { SiteSettings } from "@/domain/cms/pages";
import { bannerActive } from "@/domain/cms/banner";
import { AnnouncementWindow } from "./announcement-window";

/** WEB-013: site-wide announcement above the header, inside its start and end window. */
export function Announcement({ settings, now }: { settings: SiteSettings; now: Date }) {
  // Render while the window is current or still ahead; the client wrapper handles the exact times.
  if (!settings.bannerOn || !settings.bannerText || (settings.bannerEnds && now >= new Date(settings.bannerEnds))) return null;
  const link = settings.bannerLink.label && settings.bannerLink.href ? settings.bannerLink : null;
  return (
    <AnnouncementWindow starts={settings.bannerStarts} ends={settings.bannerEnds} initial={bannerActive(settings, now)}>
    <div role="region" aria-label="Announcement" className="relative z-50 bg-burgundy-900 text-white">
      <p className="container-x flex min-h-11 flex-wrap items-center justify-center gap-x-3 gap-y-1 py-2 text-center text-small">
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-pink-300" />
        <span>{settings.bannerText}</span>
        {link && (
          <Link href={link.href} className="font-semibold text-pink-100 underline decoration-pink-300 underline-offset-4 hover:text-white">
            {link.label}
          </Link>
        )}
      </p>
    </div>
    </AnnouncementWindow>
  );
}
