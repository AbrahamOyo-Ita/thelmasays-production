import type { Metadata } from "next";
import Link from "next/link";
import { ARTICLE_STATUS } from "@/components/admin/content/labels";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { ArticleCover } from "@/components/public/articles";
import { ButtonLink } from "@/components/ui/button";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { demoArticles } from "@/content/demo-articles";
import { listArticles, type ArticleRow } from "@/domain/cms/articles";
import { TOPIC_LABEL } from "@/domain/cms/topics";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Content" };
export const dynamic = "force-dynamic";

/** WEB-002: articles in every state. Review first, then scheduled, drafts and live. */
export default async function ContentAdmin() {
  const session = await requireStaff();
  const live = session.mode === "live";
  const data = live
    ? await listArticles(session.actor)
    : {
        rights: { write: true, publish: true },
        articles: demoArticles.map<ArticleRow>((a, i) => ({ id: `demo-${i}`, slug: a.slug, title: a.title, topic: a.topic, status: "published", coverUrl: null, updatedAt: a.updatedAt, publishedAt: a.publishedAt, publishAt: null })),
      };
  const { rights, articles } = data;
  if (!rights.write) {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">Content</h1>
        <p className="mt-2 text-small text-grey-500">You need the content editor or publisher role to work on articles. Ask the owner.</p>
      </div>
    );
  }
  const review = articles.filter((a) => a.status === "in_review").length;

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Content</h1>
            {!live && <DemoLabel />}
          </div>
          <p className="mt-1 text-small text-grey-500">
            Write, review and publish articles for the Insights page. {rights.publish ? "You can publish." : "A publisher reviews before anything goes live."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/admin/content/pages" variant="secondary">Pages</ButtonLink>
          <ButtonLink href="/admin/content/media" variant="secondary">Media library</ButtonLink>
          <ButtonLink href="/admin/content/site" variant="secondary">Site, prices and policies</ButtonLink>
          <ButtonLink href="/admin/content/new" arrow>New article</ButtonLink>
        </div>
      </header>

      <Panel aria-labelledby="articles-title" className="mt-6">
        <PanelTitle id="articles-title" sub={review ? `${review} waiting for review.` : "Newest changes first."}>Articles</PanelTitle>
        {articles.length === 0 ? (
          <div className="mt-6 rounded-card bg-porcelain p-8 text-center">
            <p className="font-semibold">No articles yet.</p>
            <p className="mt-1 text-small text-grey-500">Write the first one. It stays a draft until you publish it.</p>
            <ButtonLink href="/admin/content/new" className="mt-5">Write an article</ButtonLink>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-grey-200">
            {articles.map((a) => {
              const s = ARTICLE_STATUS[a.status];
              const href = live ? `/admin/content/${a.id}` : `/insights/${a.slug}`;
              return (
                <li key={a.id} className="relative grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-4 rounded-tile px-2 py-3 hover:bg-pink-50">
                  <ArticleCover article={{ ...a, coverAlt: "" }} sizes="72px" className="aspect-[4/3] w-[4.5rem] rounded-tile" />
                  <div className="min-w-0">
                    <Link href={href} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">{a.title}</Link>
                    <p className="truncate text-micro text-grey-500">
                      {TOPIC_LABEL[a.topic]} · {a.status === "scheduled" && a.publishAt ? `Publishes ${formatDate(a.publishAt)}, ${formatTime(a.publishAt)}`
                        : a.status === "published" && a.publishedAt ? `Live since ${formatDate(a.publishedAt)}` : `Edited ${formatDate(a.updatedAt)}`}
                    </p>
                  </div>
                  <StatusBadge status={s.tone}>{s.label}</StatusBadge>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
