import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { MediaManager } from "@/components/admin/media/media-manager";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { canWriteContent } from "@/domain/cms/articles";
import { listMedia } from "@/domain/cms/media-library";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate } from "@/lib/time";
import { mediaUrl } from "@/lib/media-file";

export const metadata: Metadata = { title: "Media library" };
export const dynamic = "force-dynamic";

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string; archived?: string }> }) {
  const s = await requireStaff();
  const live = s.mode === "live";
  const allowed = live && await canWriteContent(s.actor);
  const query = await searchParams;
  const kind = query.kind === "image" || query.kind === "video" ? query.kind : undefined;
  const items = allowed ? await listMedia(s.actor, { kind, q: query.q, archived: query.archived === "1" }) : [];
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header>
        <p className="text-small"><Link href="/admin/content" className="text-burgundy-700 underline underline-offset-4">Content</Link></p>
        <div className="mt-1 flex items-center gap-3">
          <h1 className="font-display text-[1.75rem] leading-tight">Media library</h1>
          {!live && <DemoLabel />}
        </div>
        <p className="mt-1 text-small text-grey-500">Keep images and videos here, then place them in pages. Each item shows where it is used.</p>
      </header>
      {!allowed ? <p className="mt-6 rounded-card bg-porcelain p-5 text-small text-grey-700">Sign in with content rights and connect storage to manage media.</p> : (
        <>
          <div className="mt-6"><MediaManager /></div>
          <Panel aria-labelledby="library-title" className="mt-6">
            <PanelTitle id="library-title" sub="Newest first. Archived items are hidden unless selected.">Library</PanelTitle>
            <form className="mt-4 flex flex-wrap items-end gap-3" action="/admin/content/media">
              <label className="text-small font-semibold">Search <input name="q" defaultValue={query.q ?? ""} className="ml-2 min-h-11 rounded-input border border-grey-300 px-3" /></label>
              <label className="text-small font-semibold">Type <select name="kind" defaultValue={kind ?? ""} className="ml-2 min-h-11 rounded-input border border-grey-300 px-3"><option value="">All</option><option value="image">Images</option><option value="video">Videos</option></select></label>
              <label className="flex min-h-11 items-center gap-2 text-small"><input type="checkbox" name="archived" value="1" defaultChecked={query.archived === "1"} />Archived</label>
              <button type="submit" className="min-h-11 rounded-input bg-burgundy-700 px-5 font-semibold text-white">Filter</button>
            </form>
            {items.length === 0 ? <p className="mt-6 rounded-card bg-porcelain p-6 text-small text-grey-700">No media matches. Add a video link or upload a file above.</p> : (
              <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((m) => (
                  <li key={m.id} className="relative overflow-hidden rounded-card border border-grey-200 bg-white">
                    <div className="aspect-video bg-grey-100">
                      {m.kind === "image" && m.path ? (
                        // eslint-disable-next-line @next/next/no-img-element -- admin library thumbnail
                        <img src={mediaUrl(m.path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                      ) : m.source === "youtube" && m.externalId ? (
                        // eslint-disable-next-line @next/next/no-img-element -- provider thumbnail
                        <img src={`https://i.ytimg.com/vi/${m.externalId}/hqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover" />
                      ) : <div className="flex h-full items-center justify-center text-small text-grey-500">Video</div>}
                    </div>
                    <div className="p-4">
                      <Link href={`/admin/content/media/${m.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">{m.title}</Link>
                      <p className="mt-1 text-micro text-grey-500">{m.source} · {formatDate(m.createdAt)}</p>
                      <div className="mt-2"><StatusBadge status={m.status === "ready" ? "success" : "neutral"}>{m.status}</StatusBadge></div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
