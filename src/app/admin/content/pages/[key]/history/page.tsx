import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getActor } from "@/lib/auth/actor";
import { getEntry, listRevisions } from "@/domain/cms/service";
import { guard } from "@/components/admin/content/access";
import { RestoreButton } from "@/components/admin/content/restore-button";
import { EntryStatus, when } from "@/components/admin/content/status";
import { StatusBadge } from "@/components/ui/labels";

export const metadata: Metadata = { title: "Version history" };
export const dynamic = "force-dynamic";

export default async function HistoryPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[a-z0-9-]{1,40}$/.test(key)) notFound();
  const r = await guard(async () => {
    const actor = await getActor();
    const [entry, revisions] = await Promise.all([getEntry(actor, key), listRevisions(actor, key)]);
    return { entry: entry.entry, revisions };
  });
  if (!r.ok) return r.view;
  const { entry, revisions } = r.data;
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-12 md:px-8 md:pt-8">
      <Link href={`/admin/content/pages/${key}`} className="flex min-h-11 items-center gap-1 text-small font-semibold text-grey-700 hover:text-grey-950">
        <span aria-hidden="true">←</span> Back to {entry.title}
      </Link>
      <header className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em]">Version history</h1>
          <p className="mt-1 text-small text-grey-500">Every published version of {entry.title}. Restoring copies a version into your draft. Nothing goes live until you publish.</p>
        </div>
        <EntryStatus entry={entry} />
      </header>
      {revisions.length === 0 ? (
        <div className="mt-8 rounded-card bg-porcelain p-8 text-center">
          <p className="font-semibold">Nothing published yet</p>
          <p className="mt-2 text-small text-grey-700">The site is showing the built-in version of this page. Each time you publish, a version appears here.</p>
        </div>
      ) : (
        <ol className="surface mt-8 divide-y divide-grey-100 overflow-hidden">
          {revisions.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 md:px-5">
              <span className="tabular w-10 font-semibold text-grey-500">v{v.number}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{when(v.publishedAt)}</span>
                <span className="block text-micro text-grey-500">{v.publishedBy}</span>
              </span>
              {v.isLive ? (
                <span className="flex flex-wrap items-center gap-3">
                  <StatusBadge status="success">Live now</StatusBadge>
                  {entry.hasChanges && <RestoreButton pageKey={key} revisionId={v.id} number={v.number} version={entry.version} discard />}
                </span>
              ) : (
                <RestoreButton pageKey={key} revisionId={v.id} number={v.number} version={entry.version} />
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
