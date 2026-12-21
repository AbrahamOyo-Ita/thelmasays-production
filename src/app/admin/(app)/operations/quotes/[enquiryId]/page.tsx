import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { getQuoteBuilder } from "@/domain/ops/quotes";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { formatNaira } from "@/lib/money";
import { AddLineForm, NewQuoteForm, RemoveLineForm, SendQuoteForm, TermsForm,
  HoldEngagementForm, EngagementTermsSettingsForm } from "@/components/admin/cleaning/quote-forms";

export const metadata: Metadata = { title: "Build quote" };
export const dynamic = "force-dynamic";

export default async function QuoteBuilderPage({ params }: { params: Promise<{ enquiryId: string }> }) {
  const session = await requireStaff();
  const { enquiryId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(enquiryId)) notFound();
  const data = session.mode === "live" ? await getQuoteBuilder(session.actor, enquiryId) : null;
  if (session.mode === "live" && !data) notFound();
  const quote = data?.quote;
  const isEngagement = data?.enquiry.unit_slug === "compere" || data?.enquiry.unit_slug === "speaking";
  const needsTerms = isEngagement || data?.enquiry.unit_slug === "productions";
  const hasHold = data?.engagement?.reservation_status === "held" || data?.engagement?.reservation_status === "confirmed";
  const total = data?.lines.reduce((n, l) => n + BigInt(l.amount_kobo), 0n) ?? 0n;
  return <div className="pt-3 pb-6 md:pt-5">
    <Link href="/admin/enquiries" className="text-small font-semibold text-burgundy-700">← Enquiries</Link>
    <div className="mt-4 flex items-center gap-3"><h1 className="font-display text-[1.75rem] md:text-[2rem]">Build quote</h1>{!data && <DemoLabel />}</div>
    <p className="mt-1 text-small text-grey-500">{data ? `${data.enquiry.reference} · ${data.enquiry.customer_name}` : "Preview the quote builder after accounts and data are connected."}</p>
    {!data ? <Panel className="mt-6"><PanelTitle sub="A sample quote preview. Connect the database to edit and send quotes.">Quotation</PanelTitle>
      <div className="mt-4 flex items-center gap-3"><span className="text-small text-grey-500">Version 1</span><StatusBadge status="neutral">Draft</StatusBadge></div>
      <div className="mt-4 flex justify-between border-t border-grey-200 py-3 text-small"><span>Office clean (demo) × 1</span><span className="tabular font-semibold">₦120,000</span></div>
      <p className="text-right font-semibold">Total: ₦120,000</p><p className="mt-4 text-small text-grey-700">Add approved prices and send a live quote after connecting the database.</p>
    </Panel> : <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid gap-5">
        {isEngagement && <Panel><PanelTitle sub="The calendar label is for staff only. Hold the date before drafting a quote.">Event date</PanelTitle>
          <p className="mt-3 text-small text-grey-700">Calendar: {data.engagement?.calendar_label.replaceAll("_", " ") ?? "Unavailable"} · Reservation: {data.engagement?.reservation_status ?? "none"}</p>
          {!hasHold && <HoldEngagementForm enquiryId={enquiryId} keyValue={randomUUID()} />}
        </Panel>}
        {needsTerms && <Panel><PanelTitle sub="Set approved deposit terms for this business before sending a quote.">Quotation settings</PanelTitle>
          <EngagementTermsSettingsForm enquiryId={enquiryId} settings={data.termsSettings} />
        </Panel>}
        <Panel><PanelTitle sub="Use approved line prices or enter a custom amount. No prices are assumed.">Quotation</PanelTitle>
          {!quote ? <div className="mt-5">{isEngagement && !hasHold ?
            <p className="text-small text-grey-700">Hold the event date to begin a quote.</p> :
            <NewQuoteForm enquiryId={enquiryId} keyValue={randomUUID()} />}</div> : <>
            <div className="mt-4 flex items-center gap-3"><span className="text-small text-grey-500">Version {quote.version}</span>
              <StatusBadge status={quote.status === "accepted" ? "success" : quote.status === "draft" ? "neutral" : "info"}>{quote.status}</StatusBadge></div>
            <ul className="mt-4 divide-y divide-grey-200">
              {data.lines.map((l) => <li key={l.id} className="flex items-center justify-between gap-4 py-3 text-small">
                <div><span className="font-semibold">{l.label}</span><span className="text-grey-500"> · {l.quantity} × {formatNaira(BigInt(l.unit_price_kobo))}</span></div>
                <div className="flex items-center gap-2"><span className="tabular font-semibold">{formatNaira(BigInt(l.amount_kobo))}</span>
                  {quote.status === "draft" && <RemoveLineForm enquiryId={enquiryId} lineId={l.id} />}</div>
              </li>)}
            </ul>
            <p className="mt-3 text-right font-semibold">Total: <span className="tabular">{formatNaira(total)}</span></p>
            {quote.status === "draft" && <>
              <AddLineForm enquiryId={enquiryId} quoteId={quote.id} catalogue={data.catalogue} engagement={isEngagement} />
              <TermsForm enquiryId={enquiryId} quoteId={quote.id} terms={quote.terms} />
              <div className="mt-5"><SendQuoteForm enquiryId={enquiryId} quoteId={quote.id} /></div>
            </>}
            {quote.status !== "draft" && quote.expires_at && <p className="mt-4 text-small text-grey-700">Quote expires {quote.expires_at.toLocaleDateString("en-GB", { timeZone: "Africa/Lagos" })}.</p>}
            {["sent","viewed","expired","declined","superseded"].includes(quote.status) && <div className="mt-5"><NewQuoteForm enquiryId={enquiryId} keyValue={randomUUID()} /></div>}
          </>}
        </Panel>
      </div>
      <aside><Panel><PanelTitle>Request details</PanelTitle><dl className="mt-4 grid gap-3 text-small">
        {Object.entries(data.enquiry.details).map(([key, value]) => <div key={key}><dt className="text-grey-500">{key}</dt><dd className="font-semibold">{String(value ?? "")}</dd></div>)}
      </dl></Panel></aside>
    </div>}
  </div>;
}
