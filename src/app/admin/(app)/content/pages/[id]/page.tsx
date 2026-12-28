import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/zod";
import { PageEditor, PageStatusButton } from "@/components/admin/pages/page-editor";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { emptyBlock, liveBlocks } from "@/domain/cms/blocks";
import { getPage } from "@/domain/cms/pages";
import { listMedia } from "@/domain/cms/media-library";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Edit page" };
export const dynamic = "force-dynamic";

export default async function PageEdit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireStaff();
  const live = session.mode === "live";
  const isNew = id === "new";
  if (!isNew && !z.uuid().safeParse(id).success) notFound();
  const found = !isNew && live ? await getPage(session.actor, id) : null;
  if (!isNew && !found) notFound();
  const rights = found?.rights ?? { write: true, publish: live ? false : true };
  const p = found?.page;
  // Blocks that no longer match the schema are dropped, never shown half-broken.
  const blocks = p ? liveBlocks(p.blocks) : [emptyBlock("hero")];
  const library = live && rights.write ? (await listMedia(session.actor)).map((m) => ({
    id: m.id, kind: m.kind, title: m.title, path: m.path, alt: m.alt,
  })) : [];

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header>
        <p className="text-small"><Link href="/admin/content/pages" className="text-burgundy-700 underline-offset-4 hover:underline">Pages</Link></p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{p ? p.title : "New page"}</h1>
          {p && <StatusBadge status={p.status === "published" ? "success" : "neutral"}>{p.status === "published" ? "Live" : p.status === "archived" ? "Archived" : "Draft"}</StatusBadge>}
          {!live && <DemoLabel />}
        </div>
      </header>
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <PageEditor page={{ id: p?.id ?? "", slug: p?.slug ?? "", title: p?.title ?? "", seoTitle: p?.seoTitle ?? "", seoDescription: p?.seoDescription ?? "", blocks }} canEdit={rights.write} library={library} />
        {p && (
          <Panel aria-labelledby="status-title" className="h-fit">
            <PanelTitle id="status-title" sub={p.status === "published" && p.publishedAt ? `Version ${p.liveVersion}, live since ${formatDate(p.publishedAt)}.` : "Not on the site."}>Publishing</PanelTitle>
            {p.status === "published" && <p className="mt-3 text-small"><Link href={`/${p.slug}`} className="font-semibold text-burgundy-700 underline underline-offset-4">View the live page</Link></p>}
            {p.pending && <p className="mt-3 rounded-card bg-warning-50 p-3 text-small text-warning-700">Saved changes are not live yet.</p>}
            {rights.publish ? (
              <div className="mt-4 flex flex-col gap-3">
                {p.status === "draft" && <PageStatusButton id={p.id} to="published" label="Publish" />}
                {p.status === "published" && p.pending && <PageStatusButton id={p.id} to="published" label="Publish changes" />}
                {p.status === "published" && <PageStatusButton id={p.id} to="draft" label="Unpublish" variant="secondary" />}
                {p.status !== "archived" && <PageStatusButton id={p.id} to="archived" label="Archive" variant="destructive" />}
                {p.status === "archived" && <PageStatusButton id={p.id} to="draft" label="Restore to draft" variant="secondary" />}
              </div>
            ) : (
              <p className="mt-3 text-small text-grey-500">A publisher puts pages live. Save your draft and let them know.</p>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
