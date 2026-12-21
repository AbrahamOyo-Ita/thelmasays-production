import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/staff";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssignForm } from "@/components/admin/enquiries/assign-form";
import { NoteForm } from "@/components/admin/enquiries/note-form";
import { SignedOut } from "@/components/admin/enquiries/signed-out";
import { StatusActions } from "@/components/admin/enquiries/status-actions";
import { DemoLabel, StatusBadge } from "@/components/ui/labels";
import { cn } from "@/lib/cn";
import { formatNgPhone } from "@/lib/phone";
import { formatDate, formatTime } from "@/lib/time";
import { getEnquiryRepo } from "@/domain/crm/enquiries";
import { listProductionBriefFiles } from "@/domain/ops/production-projects";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUS_TONE, SOURCE_LABEL, slaLabel } from "@/domain/crm/enquiry-status";
import { humanise, type TimelineItem } from "@/domain/crm/enquiry-types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Enquiry" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function when(d: Date) {
  return `${formatDate(d)}, ${formatTime(d)}`;
}

function detailValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "Not given";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.map(detailValue).join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function Card({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  const id = `card-${title.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={cn("rounded-panel bg-white shadow-panel p-5 md:p-6", className)}>
      <h2 id={id} className="text-small font-semibold text-grey-700">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function TimelineEntry({ item, unitName }: { item: TimelineItem; unitName: string }) {
  return (
    <li className="relative pl-7">
      <span aria-hidden="true" className={cn("absolute top-1.5 left-0 size-2.5 rounded-full ring-4 ring-white", item.kind === "note" ? "bg-burgundy-500" : "bg-grey-300")} />
      {item.kind === "note" ? (
        <>
          <p className="text-small">
            <span className="font-semibold">{item.authorName}</span> <span className="text-grey-500">added a note · {when(item.at)}</span>
          </p>
          <p className="mt-1.5 rounded-card bg-white p-3 whitespace-pre-wrap shadow-[inset_0_0_0_1px_var(--color-grey-200)]">{item.body}</p>
          <p className="mt-1 text-micro text-grey-500">Visible to {unitName} staff only</p>
        </>
      ) : (
        <>
          <p className="text-small">
            {item.from ? (
              <>
                <span className="font-semibold">{item.actorName ?? "System"}</span> moved it from {ENQUIRY_STATUS_LABEL[item.from]} to{" "}
                <span className="font-semibold">{ENQUIRY_STATUS_LABEL[item.to]}</span>
              </>
            ) : (
              <span className="font-semibold">Enquiry received</span>
            )}
            <span className="text-grey-500"> · {when(item.at)}</span>
          </p>
          {item.reason && <p className="mt-1 text-small text-grey-700">Reason: {item.reason}</p>}
        </>
      )}
    </li>
  );
}

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const repo = await getEnquiryRepo();
  if (repo.mode === "signed_out") return <SignedOut />;
  const e = await repo.get(id);
  if (!e) notFound();
  const now = new Date();
  const sla = slaLabel(e, now);
  const details = Object.entries(e.details);
  const phone = e.customer?.phone ?? null;
  const productionFiles = e.unitSlug === "productions" && session.mode === "live"
    ? await listProductionBriefFiles(session.actor, e.id) : [];

  return (
    <div className="w-full pt-3 pb-6 md:pt-5">
      <div className="flex items-center justify-between gap-3">
        <Link href="/admin/enquiries" className="inline-flex min-h-11 items-center gap-2 text-small font-semibold text-burgundy-700">
          <span aria-hidden="true">←</span> Enquiries
        </Link>
        {repo.mode === "demo" && <DemoLabel />}
      </div>

      <header className="mt-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular text-small text-grey-500">{e.reference}</span>
          <StatusBadge status={ENQUIRY_STATUS_TONE[e.status]}>{ENQUIRY_STATUS_LABEL[e.status]}</StatusBadge>
          {sla && sla.tone !== "neutral" && <StatusBadge status={sla.tone}>{sla.text}</StatusBadge>}
        </div>
        <h1 className="mt-2 font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2.25rem]">{e.customerName}</h1>
        <p className="mt-1 text-small text-grey-700">
          {e.unitName} · {humanise(e.serviceKey)} · {SOURCE_LABEL[e.source] ?? humanise(e.source)} · Received {when(e.createdAt)}
          {sla?.tone === "neutral" && sla.text !== "Replied" && <> · {sla.text}</>}
        </p>
      </header>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <div className="flex flex-col gap-6">
          {e.status === "lost" && e.lostReason && (
            <p className="rounded-card bg-grey-100 p-4 text-small">
              <span className="font-semibold">Lost:</span> {e.lostReason}
            </p>
          )}

          <Card title="What they asked for">
            {details.length ? (
              <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 sm:grid-cols-2">
                {details.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-micro text-grey-500">{humanise(k)}</dt>
                    <dd className="mt-0.5 font-medium">{detailValue(v)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-small text-grey-700">No extra details were given with this enquiry.</p>
            )}
          </Card>

          {productionFiles.length > 0 && <Card title="Reference files">
            <ul className="space-y-2 text-small">{productionFiles.map((file) => <li key={file.id}>
              <a href={`/api/admin/productions/files/${file.id}`} target="_blank" rel="noopener noreferrer"
                className="font-semibold text-burgundy-700 underline">{file.filename}<span className="sr-only"> (opens in a new tab)</span></a>
            </li>)}</ul>
          </Card>}

          <section aria-labelledby="timeline-title">
            <h2 id="timeline-title" className="font-display text-[1.375rem] leading-tight">
              Timeline
            </h2>
            {e.canNote && (
              <div className="mt-4">
                <NoteForm id={e.id} unitName={e.unitName} />
              </div>
            )}
            <ol className="relative mt-6 flex flex-col gap-5 before:absolute before:top-2 before:bottom-2 before:left-[4.5px] before:w-px before:bg-grey-200">
              {e.timeline.map((item) => (
                <TimelineEntry key={item.id} item={item} unitName={e.unitName} />
              ))}
            </ol>
          </section>
        </div>

        <aside className="flex flex-col gap-4" aria-label="Enquiry actions">
          {e.canWrite && ["crystal-clean", "compere", "speaking", "productions"].includes(e.unitSlug) && <Card title="Quotation">
            <Link href={`/admin/operations/quotes/${e.id}`} className="inline-flex min-h-11 items-center rounded-pill bg-pink-300 px-5 text-small font-semibold text-burgundy-900">Build quote</Link>
          </Card>}
          {e.canWrite && (
            <Card title="Next step">
              <StatusActions id={e.id} status={e.status} />
            </Card>
          )}
          <Card title="Owner">
            {e.canWrite ? (
              <AssignForm id={e.id} ownerId={e.ownerId} viewerId={repo.viewerId} staff={e.assignable} />
            ) : (
              <p>{e.ownerName ?? "Unassigned"}</p>
            )}
          </Card>
          <Card title="Customer">
            {e.customer ? (
              <div className="flex flex-col gap-3">
                <p className="font-semibold">{e.customer.fullName}</p>
                <ul className="flex flex-col gap-1 text-small">
                  {phone && (
                    <li>
                      {formatNgPhone(phone)} {e.customer.phoneVerified && <span className="text-success-700">· verified</span>}
                    </li>
                  )}
                  {e.customer.email && (
                    <li className="break-all">
                      {e.customer.email} {e.customer.emailVerified && <span className="text-success-700">· verified</span>}
                    </li>
                  )}
                </ul>
                <div className="flex flex-wrap gap-2">
                  {phone && (
                    <>
                      <a href={`tel:${phone}`} className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-semibold text-burgundy-700 shadow-[inset_0_0_0_1px_var(--color-grey-200)]">
                        Call
                      </a>
                      <a href={`https://wa.me/${phone.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-semibold text-burgundy-700 shadow-[inset_0_0_0_1px_var(--color-grey-200)]">
                        WhatsApp<span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </>
                  )}
                  {e.customer.email && (
                    <a href={`mailto:${e.customer.email}?subject=${encodeURIComponent(`Your enquiry ${e.reference}`)}`} className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-semibold text-burgundy-700 shadow-[inset_0_0_0_1px_var(--color-grey-200)]">
                      Email
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-small text-grey-700">You do not have access to this customer&apos;s contact details.</p>
            )}
          </Card>
          {e.attribution.length > 0 && (
            <Card title="Where they came from">
              <dl className="flex flex-col gap-2 text-small">
                {e.attribution.map((a) => (
                  <div key={a.label} className="flex justify-between gap-4">
                    <dt className="text-grey-500">{a.label}</dt>
                    <dd className="truncate font-medium">{a.value}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
