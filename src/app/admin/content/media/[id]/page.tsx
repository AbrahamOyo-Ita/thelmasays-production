import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { editorMedia, getMedia } from "@/domain/cms/service";
import { DomainError } from "@/lib/db/errors";
import { guard } from "@/components/admin/content/access";
import { MediaDetail } from "@/components/admin/content/media-detail";

export const metadata: Metadata = { title: "Media" };
export const dynamic = "force-dynamic";

export default async function MediaItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let r;
  try {
    r = await guard(async () => {
      const actor = await getActor();
      const { item, placements } = await getMedia(actor, id);
      const poster = item.posterId ? (await editorMedia(actor, [item.posterId]))[item.posterId] ?? null : null;
      return { item, placements, poster };
    });
  } catch (e) {
    if (e instanceof DomainError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  if (!r.ok) return r.view;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-12 md:px-8 md:pt-8">
      <Link href="/admin/content/media" className="flex min-h-11 items-center gap-1 text-small font-semibold text-grey-700 hover:text-grey-950">
        <span aria-hidden="true">←</span> Media library
      </Link>
      <MediaDetail item={r.data.item} placements={r.data.placements} poster={r.data.poster} />
    </div>
  );
}
