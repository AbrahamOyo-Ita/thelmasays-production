import type { Metadata } from "next";
import Link from "next/link";
import { getActor } from "@/lib/auth/actor";
import { listEntries, listMedia } from "@/domain/cms/service";
import { guard } from "@/components/admin/content/access";
import { EntryStatusDot, EntryStatus, when } from "@/components/admin/content/status";
import { MediaThumb } from "@/components/admin/content/ui";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Website" };
export const dynamic = "force-dynamic";

export default async function ContentPage() {
  const r = await guard(async () => {
    const actor = await getActor();
    const [{ entries, canPublish }, media] = await Promise.all([listEntries(actor), listMedia(actor)]);
    return { entries, canPublish, media };
  });
  if (!r.ok) return r.view;
  const { entries, canPublish, media } = r.data;
  const pages = entries.filter((e) => e.kind === "page");
  const site = entries.find((e) => e.kind === "settings");
  const waiting = entries.filter((e) => e.status === "in_review");
  const unpublished = entries.filter((e) => e.status === "draft" && e.isLive);
  const images = media.items.filter((m) => m.kind === "image").length;
  const videos = media.items.length - images;
  const live = pages.filter((p) => p.isLive).length;

  return (
    <div className="mx-auto w-full max-w-[76rem] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-12 md:px-8 md:pt-10 lg:px-10">
      <header className="relative flex flex-wrap items-end justify-between gap-5">
        <div aria-hidden="true" className="greeting-glow pointer-events-none absolute -top-24 -left-24 h-64 w-[32rem] max-w-[120vw]" />
        <div className="relative max-w-[40rem]">
          <h1 className="rise-in font-display text-[2.25rem] leading-[1.02] tracking-[-0.025em] md:text-[3.25rem]">Your website</h1>
          <p className="rise-in mt-3 text-grey-700 md:text-[1.0625rem]" style={{ ["--i" as string]: 1 }}>
            Change words, photos and videos on any page. {canPublish ? "Publish when it looks right." : "A publisher signs off before it goes live."}
          </p>
        </div>
        <div className="relative flex flex-wrap gap-2">
          <ButtonLink href="/" target="_blank" variant="ghost">
            View the website
          </ButtonLink>
          <ButtonLink href="/admin/content/media">Photos and videos</ButtonLink>
        </div>
      </header>

      {(waiting.length > 0 || unpublished.length > 0) && (
        <div className="mt-8 flex flex-col gap-2">
          {waiting.length > 0 && (
            <p className="flex items-start gap-3 rounded-card bg-warning-50 px-4 py-3 text-small text-warning-700">
              <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warning-700" />
              <span>
                <strong>Waiting for review:</strong> {waiting.map((e) => e.title).join(", ")}.
              </span>
            </p>
          )}
          {unpublished.length > 0 && (
            <p className="flex items-start gap-3 rounded-card bg-info-50 px-4 py-3 text-small text-info-700">
              <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-info-700" />
              <span>
                <strong>Not published yet:</strong> changes on {unpublished.map((e) => e.title).join(", ")}. Visitors see the last published version.
              </span>
            </p>
          )}
        </div>
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 md:mt-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-10">
        <section aria-labelledby="pages-title">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="pages-title" className="font-display text-[1.5rem] leading-tight">
              Pages
            </h2>
            <p className="text-small text-grey-500">
              {live} of {pages.length} edited and live
            </p>
          </div>
          <ul className="surface divide-y divide-grey-100 overflow-hidden">
            {pages.map((e) => (
              <li key={e.key}>
                <Link href={`/admin/content/pages/${e.key}`} className="group flex min-h-[4.5rem] items-center gap-4 px-4 py-3 transition-colors duration-[200ms] hover:bg-pink-50/60 md:px-5">
                  <span aria-hidden="true" className="grid h-11 w-9 shrink-0 place-items-center rounded-t-full rounded-b-[6px] bg-pink-50 pt-1.5 font-display text-[1.0625rem] text-burgundy-700 transition-colors duration-[200ms] group-hover:bg-burgundy-700 group-hover:text-white">
                    {e.title.charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{e.title}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <EntryStatusDot entry={e} />
                      {e.draftUpdatedAt && <span className="text-micro text-grey-500">Edited {when(e.draftUpdatedAt)}</span>}
                    </span>
                  </span>
                  <span className="hidden text-small text-grey-500 md:inline">{e.path}</span>
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className="shrink-0 text-grey-300 transition-[transform,color] duration-[200ms] group-hover:translate-x-0.5 group-hover:text-burgundy-700">
                    <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="media-title" className="on-dark admin-panel relative isolate overflow-hidden rounded-[20px] p-6 text-white shadow-[var(--shadow-glow)]">
            <h2 id="media-title" className="relative font-display text-[1.5rem] leading-tight">
              Photos and videos
            </h2>
            <p className="relative mt-2 text-small text-pink-100">
              {media.items.length === 0 ? "Upload photos and videos, or paste a YouTube, TikTok or Facebook link." : `${images} ${images === 1 ? "photo" : "photos"} and ${videos} ${videos === 1 ? "video" : "videos"}. Each one shows where it appears.`}
            </p>
            {media.items.length > 0 && (
              <ul className="relative mt-5 grid grid-cols-4 gap-2" aria-label="Latest">
                {media.items.slice(0, 4).map((m) => (
                  <li key={m.id}>
                    <Link href={`/admin/content/media/${m.id}`} className="block overflow-hidden rounded-[10px] ring-1 ring-white/10 transition-transform duration-[200ms] hover:-translate-y-0.5" aria-label={m.title}>
                      <MediaThumb media={m.preview} className="aspect-square" sizes="96px" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <ButtonLink href="/admin/content/media" variant="inverse" className="relative mt-6">
              Open the library
            </ButtonLink>
          </section>

          {site && (
            <section aria-labelledby="site-title" className="surface p-6">
              <div className="flex items-start justify-between gap-3">
                <h2 id="site-title" className="font-display text-[1.5rem] leading-tight">
                  On every page
                </h2>
                <EntryStatus entry={site} />
              </div>
              <ul className="mt-4 flex flex-col gap-2.5 text-small text-grey-700">
                {["Announcement banner", "Footer sign-off", "Contact details and social links"].map((t) => (
                  <li key={t} className="flex items-center gap-2.5">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-pink-300" />
                    {t}
                  </li>
                ))}
              </ul>
              <ButtonLink href="/admin/content/pages/site" variant="secondary" className="mt-5">
                Edit site settings
              </ButtonLink>
            </section>
          )}

        </div>
      </div>
    </div>
  );
}
