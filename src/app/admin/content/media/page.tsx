import type { Metadata } from "next";
import Link from "next/link";
import { getActor } from "@/lib/auth/actor";
import { listMedia, type MediaFilter } from "@/domain/cms/service";
import { cn } from "@/lib/cn";
import { guard } from "@/components/admin/content/access";
import { SearchInput } from "@/components/ui/controls";
import { AddMediaButtons } from "@/components/admin/content/add-media-buttons";
import { MediaThumb, ProviderBadge } from "@/components/admin/content/ui";

export const metadata: Metadata = { title: "Media library" };
export const dynamic = "force-dynamic";

type Search = { kind?: string; show?: string; q?: string };

function usageLabel(u: { live: number; draft: number }): { text: string; tone: string } {
  if (u.live > 0) return { text: u.live === 1 ? "Live in 1 place" : `Live in ${u.live} places`, tone: "text-success-700" };
  if (u.draft > 0) return { text: u.draft === 1 ? "In 1 draft" : `In ${u.draft} drafts`, tone: "text-info-700" };
  return { text: "Not used yet", tone: "text-grey-500" };
}

export default async function MediaLibraryPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const kind = sp.kind === "image" || sp.kind === "video" ? sp.kind : undefined;
  const show = sp.show === "unused" || sp.show === "archived" ? sp.show : undefined;
  const q = sp.q?.slice(0, 80) || undefined;
  const filter: MediaFilter = { kind, q, unused: show === "unused", archived: show === "archived" };
  const r = await guard(async () => listMedia(await getActor(), filter));
  if (!r.ok) return r.view;
  const { items, uploadsEnabled } = r.data;

  const href = (patch: Partial<Search>) => {
    const p = new URLSearchParams();
    const next = { kind, show, q, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const s = p.toString();
    return `/admin/content/media${s ? `?${s}` : ""}`;
  };
  const chip = (label: string, active: boolean, to: string) => (
    <Link href={to} aria-current={active ? "page" : undefined} className={cn("flex min-h-10 items-center rounded-pill px-4 text-small font-semibold transition-colors duration-[200ms]", active ? "bg-burgundy-700 text-white" : "bg-grey-100 text-grey-700 hover:text-grey-950")}>
      {label}
    </Link>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-12 md:px-8 md:pt-8">
      <Link href="/admin/content" className="flex min-h-11 items-center gap-1 text-small font-semibold text-grey-700 hover:text-grey-950">
        <span aria-hidden="true">←</span> Content
      </Link>
      <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Media library</h1>
          <p className="mt-1 text-small text-grey-500">Photos, uploaded videos and YouTube, TikTok or Facebook videos. Open any item to see where it appears.</p>
        </div>
        <AddMediaButtons uploadsEnabled={uploadsEnabled} />
      </header>

      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Filter media" className="flex flex-wrap gap-2">
          {chip("Everything", !kind, href({ kind: undefined }))}
          {chip("Images", kind === "image", href({ kind: "image" }))}
          {chip("Videos", kind === "video", href({ kind: "video" }))}
          <span aria-hidden="true" className="mx-1 hidden w-px bg-grey-200 md:block" />
          {chip("In use and unused", !show, href({ show: undefined }))}
          {chip("Not used", show === "unused", href({ show: "unused" }))}
          {chip("Archived", show === "archived", href({ show: "archived" }))}
        </nav>
        <form role="search" action="/admin/content/media" className="flex gap-2">
          {kind && <input type="hidden" name="kind" value={kind} />}
          {show && <input type="hidden" name="show" value={show} />}
          <SearchInput id="media-q" name="q" label="Search media" placeholder="Search titles" defaultValue={q} className="w-full md:w-72" submitOnClear />
        </form>
      </div>

      {items.length === 0 ? (
        <div className="mt-8 rounded-card bg-porcelain px-6 py-14 text-center">
          <p className="font-semibold">{q ? `Nothing matches "${q}".` : show === "archived" ? "Nothing archived." : show === "unused" ? "Everything in the library is in use." : "Your library is empty."}</p>
          <p className="mt-2 text-small text-grey-700">{q || show ? "Try another filter." : "Upload a photo or video, or paste a YouTube, TikTok or Facebook link to get started."}</p>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((m) => {
            const u = usageLabel(m.usage);
            return (
              <li key={m.id}>
                <Link href={`/admin/content/media/${m.id}`} className="group block rounded-card">
                  <MediaThumb media={m.preview} className={cn("rounded-card ring-burgundy-700 transition-shadow duration-[200ms] group-hover:ring-2", m.orientation === "portrait" ? "aspect-[4/5]" : "aspect-[4/3]")} sizes="(min-width: 1024px) 280px, 45vw" />
                  <span className="mt-2 flex flex-wrap items-center gap-2">
                    <ProviderBadge kind={m.kind} source={m.source} />
                    <span className={cn("text-micro font-semibold", u.tone)}>{u.text}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 block text-small font-semibold group-hover:text-burgundy-700">{m.title}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
