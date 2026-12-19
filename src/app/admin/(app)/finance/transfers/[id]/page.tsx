import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { ApproveForm, RejectForm } from "@/components/admin/finance/forms";
import { StatusBadge } from "@/components/ui/labels";
import { getTransfer } from "@/domain/fin/bank-transfers";
import { requireStaff } from "@/lib/auth/staff";
import { formatNaira } from "@/lib/money";
import { getFileStore } from "@/lib/storage";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Confirm transfer" };
export const dynamic = "force-dynamic";

export default async function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  if (session.mode !== "live" || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const t = await getTransfer(session.actor, id, getFileStore());
  if (!t) notFound();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const facts: [string, string][] = [
    ["Invoice", t.number],
    ["Business", t.unitName],
    ["Owed when uploaded", formatNaira(BigInt(t.expectedKobo))],
    ["Still owed now", formatNaira(BigInt(t.outstandingKobo))],
    ["Customer says they sent", t.claimedKobo ? formatNaira(BigInt(t.claimedKobo)) : "Not given"],
    ["Paid from", t.payerName ?? "Not given"],
    ["Customer's payment date", t.paidOn ? formatDate(new Date(`${t.paidOn}T12:00:00+01:00`)) : "Not given"],
    ["Uploaded", `${formatDate(t.createdAt)}, ${formatTime(t.createdAt)}`],
  ];

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <Link href="/admin/finance" className="inline-flex min-h-11 items-center gap-2 text-small font-semibold text-burgundy-700">
        <span aria-hidden="true">←</span> Finance
      </Link>
      <header className="mt-1 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">{t.customerName ?? "Customer"}</h1>
        <StatusBadge status={t.status === "approved" ? "success" : t.status === "rejected" ? "danger" : "warning"}>
          {t.status === "approved" ? "Confirmed" : t.status === "rejected" ? "Not confirmed" : "Check your bank"}
        </StatusBadge>
      </header>
      <p className="tabular mt-1 text-small text-grey-500">{t.reference}</p>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel aria-labelledby="receipt-title">
          <PanelTitle id="receipt-title" sub="Evidence only. The amount that counts is the one you type.">
            Receipt
          </PanelTitle>
          <div className="mt-4">
            {!t.receiptUrl ? (
              <p className="text-small text-grey-500">The receipt could not be loaded. Refresh to try again.</p>
            ) : t.receiptType === "application/pdf" ? (
              <a href={t.receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-pill bg-grey-100 px-4 font-semibold">
                Open the PDF receipt
              </a>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage, not optimisable
              <img src={t.receiptUrl} alt={`Receipt uploaded for ${t.number}`} className="max-h-[70svh] w-full rounded-card bg-grey-100 object-contain" />
            )}
          </div>
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel aria-labelledby="facts-title">
            <PanelTitle id="facts-title">Details</PanelTitle>
            <dl className="mt-3 divide-y divide-grey-100 text-small">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-grey-500">{k}</dt>
                  <dd className="tabular text-right font-semibold">{v}</dd>
                </div>
              ))}
              {t.status !== "submitted" && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-grey-500">{t.status === "approved" ? "Confirmed amount" : "Reason given"}</dt>
                  <dd className="tabular text-right font-semibold">{t.status === "approved" && t.receivedKobo ? formatNaira(BigInt(t.receivedKobo)) : t.note}</dd>
                </div>
              )}
            </dl>
          </Panel>

          {t.status === "submitted" && t.canApprove && (
            <>
              <Panel aria-labelledby="approve-title">
                <PanelTitle id="approve-title" sub="Open your bank app first. Approve only what you can see arrived.">
                  Confirm the payment
                </PanelTitle>
                <div className="mt-4">
                  <ApproveForm id={t.id} today={today} claimed={t.claimedKobo} />
                </div>
              </Panel>
              <Panel aria-labelledby="reject-title">
                <PanelTitle id="reject-title">Could not find it?</PanelTitle>
                <div className="mt-4">
                  <RejectForm id={t.id} />
                </div>
              </Panel>
            </>
          )}
          {t.status === "submitted" && !t.canApprove && (
            <Panel>
              <p className="text-small text-grey-700">Someone with payment approval for {t.unitName} confirms this. If you have that role, sign in again with two-step verification.</p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
