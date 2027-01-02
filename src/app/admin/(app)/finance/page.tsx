import type { Metadata } from "next";
import Link from "next/link";
import { Panel, PanelTitle } from "@/components/admin/dashboard/panel";
import { PayLinkForm } from "@/components/admin/finance/forms";
import { StatusBadge } from "@/components/ui/labels";
import { listTransfers, type TransferRow } from "@/domain/fin/bank-transfers";
import { EXCEPTION_HELP, listOnlinePayments, type OnlinePayment } from "@/domain/fin/online-payments";
import { getPaymentProvider } from "@/domain/fin/providers";
import { requireStaff } from "@/lib/auth/staff";
import { formatNaira } from "@/lib/money";
import { formatDate, formatTime } from "@/lib/time";

export const metadata: Metadata = { title: "Finance" };
export const dynamic = "force-dynamic";

const TONE = { submitted: "warning", approved: "success", rejected: "danger" } as const;
const LABEL = { submitted: "Check your bank", approved: "Confirmed", rejected: "Not confirmed" } as const;

function Row({ t }: { t: TransferRow }) {
  const amount = t.status === "approved" && t.receivedKobo ? t.receivedKobo : (t.claimedKobo ?? t.expectedKobo);
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-tile p-4 transition-colors duration-[200ms] hover:bg-pink-50">
      <div className="min-w-0">
        <Link href={`/admin/finance/transfers/${t.id}`} className="block truncate font-semibold after:absolute after:inset-0 after:content-['']">
          {t.customerName ?? "Customer"} · <span className="tabular">{t.number}</span>
        </Link>
        <p className="text-micro text-grey-500">
          {t.unitName} · {t.reference} · {formatDate(t.createdAt)}, {formatTime(t.createdAt)}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className="tabular font-semibold">{formatNaira(BigInt(amount))}</span>
        <StatusBadge status={TONE[t.status]}>{LABEL[t.status]}</StatusBadge>
      </div>
    </li>
  );
}

const CHANNEL: Record<string, string> = { card: "Card", bank_transfer: "Transfer", bank: "Bank", ussd: "USSD" };

function OnlineRow({ p }: { p: OnlinePayment }) {
  const [tone, label] = p.disputed ? (["danger", "Disputed"] as const) : p.status === "succeeded" ? (["success", "Paid"] as const) : (["warning", "Needs a check"] as const);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-tile p-4">
      <div className="min-w-0">
        <p className="truncate font-semibold">{p.customerName ?? "Customer"}{p.number && <> · <span className="tabular">{p.number}</span></>}</p>
        <p className="text-micro text-grey-500">
          {p.unitName} · {p.channel ? (CHANNEL[p.channel] ?? "Online") : "Online"} · {p.reference} · {formatDate(p.paidAt)}, {formatTime(p.paidAt)}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <span className="tabular font-semibold">{formatNaira(BigInt(p.amountKobo))}</span>
        <StatusBadge status={tone}>{label}</StatusBadge>
      </div>
    </li>
  );
}

export default async function FinancePage() {
  const session = await requireStaff();
  if (session.mode === "unavailable") return null;
  const [data, online] = session.mode === "live" ? await Promise.all([listTransfers(session.actor), listOnlinePayments(session.actor)]) : [null, null];
  const provider = getPaymentProvider();

  return (
    <div className="pt-3 pb-6 md:pt-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight tracking-[-0.02em] md:text-[2rem]">Finance</h1>
          <p className="mt-1 text-small text-grey-500">Online payments confirm themselves. Bank transfers count only after you confirm them against your bank.</p>
        </div>
        <Link href="/admin/settings/bank-accounts" className="inline-flex min-h-11 items-center rounded-pill bg-white px-4 text-small font-semibold shadow-panel hover:text-burgundy-700">
          Bank accounts
        </Link>
      </header>

      {!data || !online ? (
        <Panel className="mt-6">
          <p className="text-grey-700">Payments open once sign-in and the database are connected. See docs/SUPABASE-SETUP.md.</p>
        </Panel>
      ) : (
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col gap-5">
            <Panel aria-labelledby="waiting-title">
              <PanelTitle
                id="waiting-title"
                sub="Receipts customers uploaded. Check your bank app, then confirm the amount."
                action={<span className="tabular rounded-pill bg-pink-100 px-2.5 py-1 text-micro font-bold text-burgundy-700">{data.waiting.length}</span>}
              >
                Transfers to confirm
              </PanelTitle>
              {data.waiting.length ? (
                <ul className="mt-3 -mx-2">{data.waiting.map((t) => <Row key={t.id} t={t} />)}</ul>
              ) : (
                <p className="mt-4 text-small text-grey-500">Nothing to confirm. New receipts appear here and you get an email.</p>
              )}
            </Panel>
            {online.exceptions.length > 0 && (
              <Panel aria-labelledby="exceptions-title">
                <PanelTitle id="exceptions-title" sub="Money that arrived but could not be matched cleanly. Nothing is lost.">Payments to check</PanelTitle>
                <ul className="mt-3 flex flex-col gap-3">
                  {online.exceptions.map((x) => (
                    <li key={x.id} className="rounded-tile bg-warning-50 p-4 text-small">
                      <p className="flex flex-wrap justify-between gap-2 font-semibold">
                        <span className="tabular">{x.reference ?? "No reference"}{x.unitName && ` · ${x.unitName}`}</span>
                        {x.receivedKobo && <span className="tabular">{formatNaira(BigInt(x.receivedKobo))} received</span>}
                      </p>
                      <p className="mt-1 text-grey-700">{EXCEPTION_HELP[x.kind] ?? "Check this payment in Paystack."}</p>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            <Panel aria-labelledby="online-title">
              <PanelTitle
                id="online-title"
                sub="Card, USSD and transfer payments through Paystack."
                action={<StatusBadge status={!provider ? "neutral" : provider.testMode ? "warning" : "success"}>{!provider ? "Off" : provider.testMode ? "Test mode" : "On"}</StatusBadge>}
              >
                Online payments
              </PanelTitle>
              {online.recent.length ? (
                <ul className="mt-3 -mx-2">{online.recent.map((p) => <OnlineRow key={p.id} p={p} />)}</ul>
              ) : (
                <p className="mt-4 text-small text-grey-500">{provider ? "No online payments yet. They appear here as soon as Paystack confirms them." : "Turns on when the Paystack key is added. Until then customers pay by bank transfer."}</p>
              )}
            </Panel>
            <Panel aria-labelledby="recent-title">
              <PanelTitle id="recent-title">Recently decided</PanelTitle>
              {data.recent.length ? (
                <ul className="mt-3 -mx-2">{data.recent.map((t) => <Row key={t.id} t={t} />)}</ul>
              ) : (
                <p className="mt-4 text-small text-grey-500">Confirmed and declined transfers will show here.</p>
              )}
            </Panel>
          </div>
          <Panel aria-labelledby="link-title" className="self-start">
            <PanelTitle id="link-title" sub="Send a customer a private page with your bank details and a receipt upload.">
              Pay link
            </PanelTitle>
            <div className="mt-4">
              <PayLinkForm />
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
