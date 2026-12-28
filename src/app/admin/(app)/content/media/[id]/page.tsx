import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/zod";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { MediaDetailForm } from "@/components/admin/media/media-detail-form";
import { StatusBadge } from "@/components/ui/labels";
import { contentRights } from "@/domain/cms/articles";
import { getMedia, isFeatured, listMedia, mediaUsage, videoForPlayer } from "@/domain/cms/media-library";
import { VideoPlayer } from "@/components/public/cms/video-player";
import { mediaUrl } from "@/lib/media-file";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Media details" };
export const dynamic = "force-dynamic";

export default async function MediaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await requireStaff();
  if (s.mode !== "live") notFound();
  const rights = await contentRights(s.actor);
  if (!rights.write) notFound();
  const [media, usage, images, featured] = await Promise.all([getMedia(s.actor, id), mediaUsage(s.actor, id), listMedia(s.actor, { kind: "image" }), isFeatured(s.actor, id)]);
  if (!media) notFound();
  const video = videoForPlayer(media);
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <p className="text-small"><Link href="/admin/content/media" className="text-burgundy-700 underline underline-offset-4">Media library</Link></p>
      <div className="mt-1 flex items-center gap-3"><h1 className="font-display text-[1.75rem] leading-tight">{media.title}</h1><StatusBadge status={media.status === "ready" ? "success" : "neutral"}>{media.status}</StatusBadge></div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel aria-labelledby="preview-title">
          <PanelTitle id="preview-title" sub={media.source}>Preview</PanelTitle>
          <div className="mt-4">
            {media.kind === "image" && media.path ? (
              // eslint-disable-next-line @next/next/no-img-element -- admin media preview
              <img src={mediaUrl(media.path)} alt={media.alt ?? ""} className="max-h-[30rem] w-full rounded-media object-contain" />
            ) : video ? <VideoPlayer video={video} className="rounded-media" /> : <p className="text-small text-grey-500">The file is still uploading.</p>}
          </div>
          {media.url && <p className="mt-3 break-all text-small"><a href={media.url} target="_blank" rel="noopener noreferrer" className="text-burgundy-700 underline">Open original video</a></p>}
        </Panel>
        <Panel aria-labelledby="details-title"><PanelTitle id="details-title">Details</PanelTitle><div className="mt-4"><MediaDetailForm media={media} posters={images.filter((x) => x.id !== id).map((x) => ({ id: x.id, title: x.title }))} canFeature={rights.publish} featured={featured} /></div></Panel>
      </div>
      <Panel aria-labelledby="usage-title" className="mt-6">
        <PanelTitle id="usage-title" sub="A live placement must be replaced and published before this item can be archived.">Where it is used</PanelTitle>
        {usage.length === 0 ? <p className="mt-3 text-small text-grey-500">Not used on a page yet.</p> : <ul className="mt-3 divide-y divide-grey-200">
          {usage.map((p) => <li key={p.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <Link href={`/admin/content/pages/${p.id}`} className="font-semibold text-burgundy-700 underline">{p.title}</Link>
            <span className="text-small text-grey-500">{p.live ? "Live" : ""}{p.live && p.draft ? " and " : ""}{p.draft ? "Draft" : ""}</span>
          </li>)}
        </ul>}
      </Panel>
    </div>
  );
}
