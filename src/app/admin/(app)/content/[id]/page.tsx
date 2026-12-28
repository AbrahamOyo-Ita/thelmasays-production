import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "@/lib/zod";
import { ArticleEditor } from "@/components/admin/content/editor";
import { ARTICLE_STATUS } from "@/components/admin/content/labels";
import { RestoreButton, StatusPanel } from "@/components/admin/content/status-panel";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { StatusBadge } from "@/components/ui/labels";
import { getArticle } from "@/domain/cms/articles";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Edit article" };
export const dynamic = "force-dynamic";

/** WEB-002..004: edit, move through review, see history, restore a revision. */
export default async function EditArticle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireStaff();
  if (session.mode !== "live" || !z.uuid().safeParse(id).success) notFound();
  const found = await getArticle(session.actor, id);
  if (!found) notFound();
  const { rights, article: a } = found;
  const s = ARTICLE_STATUS[a.status];
  const locked = ["published", "scheduled", "archived"].includes(a.status);
  const canEdit = rights.write && (!locked || rights.publish) && a.status !== "archived";
  const ready = [
    a.body.trim().length < 50 && "Write at least a few sentences.",
    a.excerpt.trim().length < 20 && "Add a summary of at least 20 characters.",
    !a.coverPath && "Add a cover image with a description.",
  ].filter((x): x is string => Boolean(x));

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/content" className="inline-flex min-h-11 items-center text-small font-semibold text-grey-500 hover:text-grey-950">← Content</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 truncate font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{a.title}</h1>
        <StatusBadge status={s.tone}>{s.label}</StatusBadge>
      </div>
      <p className="mt-1 mb-6 text-small text-grey-500">
        {a.status === "published" && a.publishedAt ? <>Live since {formatDate(a.publishedAt)}. <Link href={`/insights/${a.slug}`} className="font-semibold text-burgundy-700 underline underline-offset-4">View on site</Link></>
          : a.status === "scheduled" && a.publishAt ? `Publishes ${formatDate(a.publishAt)} at ${formatTime(a.publishAt)}.`
          : locked && !rights.publish ? "Only a publisher can change this article." : `Last saved ${formatDate(a.updatedAt)} at ${formatTime(a.updatedAt)}.`}
      </p>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 2xl:grid-cols-[minmax(0,1fr)_20rem]">
        <ArticleEditor live canEdit={canEdit} initial={{
          id: a.id, title: a.title, slug: a.slug, excerpt: a.excerpt, body: a.body, topic: a.topic, author: a.author,
          coverPath: a.coverPath ?? "", coverUrl: a.coverUrl, coverAlt: a.coverAlt, seoTitle: a.seoTitle, seoDescription: a.seoDescription,
        }} />
        <div className="flex flex-col gap-5">
          <Panel aria-labelledby="publish-title">
            <PanelTitle id="publish-title" sub="Save your changes first.">Publishing</PanelTitle>
            <div className="mt-4">
              <StatusPanel id={a.id} status={a.status} canPublish={rights.publish} canWrite={rights.write}
                mineInReview={a.status === "in_review" && a.lastEditedByMe} ready={ready} />
            </div>
          </Panel>
          {a.revisions.length > 0 && (
            <Panel aria-labelledby="rev-title">
              <PanelTitle id="rev-title" sub="Each publish and each live edit is kept.">Revisions</PanelTitle>
              <ul className="mt-3 divide-y divide-grey-200">
                {a.revisions.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-small font-semibold">Revision {r.number}{r.mine ? " · you" : ""}</p>
                      <p className="text-micro text-grey-500">{formatDate(r.at)}, {formatTime(r.at)}</p>
                    </div>
                    {rights.publish && <RestoreButton revisionId={r.id} articleId={a.id} slug={a.slug} />}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel aria-labelledby="hist-title">
            <PanelTitle id="hist-title">History</PanelTitle>
            <ol className="mt-3 flex flex-col gap-3">
              {a.history.map((h, i) => (
                <li key={i} className="text-small">
                  <p><span className="font-semibold">{ARTICLE_STATUS[h.to].label}</span>{h.mine ? <span className="text-grey-500"> · you</span> : null}</p>
                  <p className="text-micro text-grey-500">{formatDate(h.at)}, {formatTime(h.at)}</p>
                  {h.note && <p className="mt-1 rounded-card bg-porcelain p-2 text-micro text-grey-700">{h.note}</p>}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
