import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { ButtonLink } from "@/components/ui/button";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { listPages } from "@/domain/cms/pages";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Pages" };
export const dynamic = "force-dynamic";

const STATUS = { draft: { label: "Draft", tone: "neutral" }, published: { label: "Live", tone: "success" }, archived: { label: "Archived", tone: "neutral" } } as const;

/** WEB-001: pages built from blocks. */
export default async function PagesAdmin() {
  const session = await requireStaff();
  const live = session.mode === "live";
  const { rights, pages } = live ? await listPages(session.actor) : { rights: { write: true, publish: true }, pages: [] };
  if (!rights.write) {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">Pages</h1>
        <p className="mt-2 text-small text-grey-500">You need the content editor or publisher role to build pages. Ask the owner.</p>
      </div>
    );
  }
  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-small"><Link href="/admin/content" className="text-burgundy-700 underline-offset-4 hover:underline">Content</Link></p>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Pages</h1>
            {!live && <DemoLabel />}
          </div>
          <p className="mt-1 max-w-2xl text-small text-grey-500">Build new pages from blocks: hero, text, images, cards, questions and more. Drafts stay private until a publisher publishes them.</p>
        </div>
        <ButtonLink href="/admin/content/pages/new" arrow>New page</ButtonLink>
      </header>
      <Panel aria-labelledby="pages-title" className="mt-6">
        <PanelTitle id="pages-title" sub="Newest changes first.">All pages</PanelTitle>
        {pages.length === 0 ? (
          <div className="mt-6 rounded-card bg-porcelain p-8 text-center">
            <p className="font-semibold">{live ? "No pages yet." : "Pages appear here once the database is connected."}</p>
            <p className="mt-1 text-small text-grey-500">Build a landing page for a campaign, a partner or an event.</p>
            <ButtonLink href="/admin/content/pages/new" className="mt-5">Build a page</ButtonLink>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-grey-200">
            {pages.map((p) => (
              <li key={p.id} className="relative flex items-center justify-between gap-4 rounded-tile px-2 py-3 hover:bg-pink-50">
                <div className="min-w-0">
                  <Link href={`/admin/content/pages/${p.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">{p.title}</Link>
                  <p className="truncate text-micro text-grey-500">/{p.slug} · {p.publishedAt && p.status === "published" ? `Version ${p.liveVersion}, live since ${formatDate(p.publishedAt)}` : `Edited ${formatDate(p.updatedAt)}`}</p>
                </div>
                <StatusBadge status={STATUS[p.status].tone}>{STATUS[p.status].label}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
