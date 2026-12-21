import type { Metadata } from "next";
import Link from "next/link";
import { BannerForm, BlockForm, ActionButton, PolicyForm, type BlockDraft } from "@/components/admin/site/forms";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { businesses, personalServices } from "@/content/demo";
import { loadSiteAdmin, POLICY_TITLE, priceText, type AdminBlock, type AdminPolicy } from "@/domain/cms/site-content";
import { requireStaff } from "@/lib/auth/staff";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Site content" };
export const dynamic = "force-dynamic";

const lagosLocal = (d: Date) => new Date(d.getTime() + 3600_000).toISOString().slice(0, 16);

/** Preview rows: the written defaults, nothing pending. */
function previewBlocks(): AdminBlock[] {
  const base = { live: null, draftPriceMode: "quote" as const, draftPriceKobo: null, livePriceMode: "quote" as const, livePriceKobo: null, priceApprovedAt: null, publishedAt: null, pending: false };
  return [
    ...businesses.map((b) => ({ ...base, key: `business.${b.slug}`, label: b.name, draft: { name: b.name, line: b.line, cta_label: b.cta.label } })),
    ...personalServices.map((s) => ({ ...base, key: `service.${s.id}`, label: s.name, draft: { name: s.name, line: s.promise, points: s.points, cta_label: s.cta } })),
  ];
}

function defaultsFor(key: string) {
  const [kind, slug] = key.split(".");
  if (kind === "business") {
    const b = businesses.find((x) => x.slug === slug);
    return { name: b?.name ?? "", line: b?.line ?? "", points: [] as string[], cta: b?.cta.label ?? "" };
  }
  const s = personalServices.find((x) => x.id === slug);
  return { name: s?.name ?? "", line: s?.promise ?? "", points: s?.points ?? [], cta: s?.cta ?? "" };
}

function toDraft(b: AdminBlock): BlockDraft {
  const def = defaultsFor(b.key);
  const d = b.draft;
  return {
    key: b.key, service: b.key.startsWith("service."),
    name: d.name ?? def.name, line: d.line ?? def.line, points: (d.points ?? def.points).join("\n"), ctaLabel: d.cta_label ?? def.cta,
    priceMode: b.draftPriceMode, price: b.draftPriceKobo === null ? "" : (b.draftPriceKobo / 100n).toString(),
  };
}

/** WEB-005, WEB-006, WEB-013: the words, prices, policies and banner on the public site. */
export default async function SiteContentAdmin() {
  const session = await requireStaff();
  const live = session.mode === "live";
  const data = live
    ? await loadSiteAdmin(session.actor)
    : { rights: { write: true, publish: true }, blocks: previewBlocks(), policies: Object.entries(POLICY_TITLE).map<AdminPolicy>(([slug, title]) => ({ slug, title, draftBody: "", body: null, version: 0, publishedAt: null, pending: false })), announcements: [] };
  const { rights, blocks, policies, announcements } = data;
  if (!rights.write) {
    return (
      <div className="pt-5">
        <h1 className="font-display text-[2rem]">Site content</h1>
        <p className="mt-2 text-small text-grey-500">You need the content editor or publisher role to change the site. Ask the owner.</p>
      </div>
    );
  }
  const now = new Date();
  const groups: [string, string, AdminBlock[]][] = [
    ["biz", "Business cards", blocks.filter((b) => b.key.startsWith("business."))],
    ["svc", "Work with Thelma", blocks.filter((b) => b.key.startsWith("service."))],
  ];

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header>
        <p className="text-small"><Link href="/admin/content" className="text-burgundy-700 underline-offset-4 hover:underline">Content</Link></p>
        <div className="mt-1 flex items-center gap-3">
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Site content</h1>
          {!live && <DemoLabel />}
        </div>
        <p className="mt-1 max-w-2xl text-small text-grey-500">
          Edit the cards, prices, policies and banner. Edits are drafts until a publisher puts them live. {rights.publish ? "You can publish, and publishing a price records you as its approver." : "A publisher approves prices."}
        </p>
      </header>

      {groups.map(([id, title, list]) => (
        <Panel key={id} aria-labelledby={`${id}-title`} className="mt-6">
          <PanelTitle id={`${id}-title`} sub="Open a card to edit it.">{title}</PanelTitle>
          <ul className="mt-3 divide-y divide-grey-200">
            {list.map((b) => (
              <li key={b.key}>
                <details className="group py-3">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-tile px-2 hover:bg-pink-50">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{b.label}</span>
                      <span className="tabular block text-micro text-grey-500">
                        Live: {priceText(b.livePriceMode, b.livePriceKobo)}
                        {b.priceApprovedAt && ` · price approved ${formatDate(b.priceApprovedAt)}`}
                      </span>
                    </span>
                    {b.pending ? <StatusBadge status="warning">Draft changes</StatusBadge> : <StatusBadge status="success">Up to date</StatusBadge>}
                  </summary>
                  <div className="mt-4 flex flex-col gap-4 px-2">
                    <BlockForm d={toDraft(b)} />
                    {rights.publish && b.pending && (
                      <div className="rounded-card bg-porcelain p-4">
                        <p className="tabular text-small">Going live: <strong>{priceText(b.draftPriceMode, b.draftPriceKobo)}</strong></p>
                        <div className="mt-3"><ActionButton action="publishBlock" fields={{ key: b.key }} label="Approve and publish" /></div>
                      </div>
                    )}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Panel>
      ))}

      <Panel aria-labelledby="pol-title" className="mt-6">
        <PanelTitle id="pol-title" sub="Each publish keeps a numbered version.">Policies</PanelTitle>
        <ul className="mt-3 divide-y divide-grey-200">
          {policies.map((p) => (
            <li key={p.slug}>
              <details className="py-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-tile px-2 hover:bg-pink-50">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{p.title}</span>
                    <span className="block text-micro text-grey-500">{p.publishedAt ? `Version ${p.version}, live since ${formatDate(p.publishedAt)}` : "Not published. The page says it is in legal review."}</span>
                  </span>
                  {p.pending ? <StatusBadge status="warning">Draft changes</StatusBadge> : p.body ? <StatusBadge status="success">Live</StatusBadge> : <StatusBadge status="neutral">Empty</StatusBadge>}
                </summary>
                <div className="mt-4 flex flex-col gap-4 px-2">
                  <PolicyForm slug={p.slug} title={p.title} body={p.draftBody} />
                  <p className="text-small"><Link href={`/policies/${p.slug}`} className="text-burgundy-700 underline-offset-4 hover:underline">View the public page</Link></p>
                  {rights.publish && p.pending && <div><ActionButton action="publishPolicy" fields={{ slug: p.slug }} label={`Publish version ${p.version + 1}`} /></div>}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel aria-labelledby="ban-title" className="mt-6">
        <PanelTitle id="ban-title" sub="One at a time, at the bottom of every public page.">Announcement banner</PanelTitle>
        {announcements.length > 0 && (
          <ul className="mt-3 divide-y divide-grey-200">
            {announcements.map((a) => {
              const on = !a.endedAt && a.startsAt <= now && a.endsAt > now;
              const upcoming = !a.endedAt && a.startsAt > now;
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-2 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{a.message}</p>
                    <p className="text-micro text-grey-500">{formatDate(a.startsAt)}, {formatTime(a.startsAt)} to {formatDate(a.endsAt)}, {formatTime(a.endsAt)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={on ? "success" : upcoming ? "info" : "neutral"}>{on ? "Showing" : upcoming ? "Scheduled" : "Ended"}</StatusBadge>
                    {rights.publish && (on || upcoming) && <ActionButton action="endBanner" fields={{ id: a.id }} label="Take down" variant="secondary" />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {rights.publish ? (
          <div className="mt-4"><BannerForm start={lagosLocal(now)} end={lagosLocal(new Date(now.getTime() + 7 * 86400_000))} /></div>
        ) : (
          <p className="mt-3 text-small text-grey-500">A publisher puts up banners.</p>
        )}
      </Panel>
    </div>
  );
}
