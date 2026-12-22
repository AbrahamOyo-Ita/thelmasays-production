"use client";

import { m, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { NeedsYouItem } from "@/content/admin-demo";
import { StatusDot } from "@/components/ui/labels";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";

/** Each business keeps one monogram and one token pairing everywhere in the admin. */
export const unitMark: Record<string, { mark: string; className: string }> = {
  "Crystal Clean": { mark: "Cc", className: "bg-pink-100 text-burgundy-700" },
  Speaking: { mark: "Sp", className: "bg-burgundy-700 text-white" },
  Compere: { mark: "Cm", className: "bg-pink-300 text-burgundy-900" },
  Coaching: { mark: "Co", className: "bg-grey-100 text-burgundy-700" },
  Productions: { mark: "Pr", className: "bg-burgundy-900 text-pink-100" },
  Training: { mark: "Tr", className: "bg-pink-50 text-burgundy-700" },
  HerHaven: { mark: "Hh", className: "bg-pink-100 text-burgundy-900" },
};

/** Swipe right to approve where allowed (PRD §14). Every approval goes through a confirm dialog that restates object, amount and effect. */
export function NeedsYou({ items: initial }: { items: (Omit<NeedsYouItem, "amountKobo"> & { amountKobo?: string })[] }) {
  const [items, setItems] = useState(initial);
  const [confirm, setConfirm] = useState<(typeof initial)[number] | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!items.length) {
    return (
      <div className="rounded-card bg-porcelain p-6 text-center">
        <p className="font-semibold">Nothing needs you right now.</p>
        <p className="mt-1 text-small text-grey-500">New approvals and conflicts will appear here.</p>
      </div>
    );
  }

  return (
    <>
      <ul className="surface divide-y divide-grey-100 overflow-hidden">
        {items.map((it) => (
          <Row key={it.id} item={it} onApprove={() => setConfirm(it)} />
        ))}
      </ul>
      {confirm && (
        <ConfirmDialog
          item={confirm}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setItems((xs) => xs.filter((x) => x.id !== confirm.id));
            setToast(`Approved (demo). ${confirm.kind} for ${confirm.title.split(" · ")[0]}.`);
            setConfirm(null);
          }}
        />
      )}
      <div aria-live="polite" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 lg:bottom-4 lg:left-auto lg:w-96">
        {toast && <p className="rounded-card bg-grey-950 px-4 py-3 text-small text-white">{toast}</p>}
      </div>
    </>
  );
}

function Row({ item, onApprove }: { item: Omit<NeedsYouItem, "amountKobo"> & { amountKobo?: string }; onApprove: () => void }) {
  const x = useMotionValue(0);
  const bg = useTransform(x, [0, 96], ["rgba(233,245,238,0)", "rgba(233,245,238,1)"]);
  const amount = item.amountKobo ? formatNaira(BigInt(item.amountKobo)) : null;
  const [ref, headline] = item.title.includes(" · ") ? (item.title.split(" · ") as [string, string]) : [null, item.title];
  return (
    <li className="relative overflow-hidden">
      {item.approvable && (
        <m.div aria-hidden="true" style={{ backgroundColor: bg }} className="absolute inset-0 flex items-center pl-5 text-small font-semibold text-success-700">
          Approve
        </m.div>
      )}
      <m.div
        drag={item.approvable ? "x" : false}
        dragConstraints={{ left: 0, right: 120 }}
        dragElastic={0.1}
        dragSnapToOrigin
        style={{ x }}
        onDragEnd={(_e, info: PanInfo) => {
          if (info.offset.x > 96) onApprove();
        }}
        className="relative flex items-start gap-4 bg-white px-4 py-4 md:items-center md:px-5"
      >
        <span aria-hidden="true" className={cn("grid size-11 shrink-0 place-items-center rounded-[12px] font-display text-[1.0625rem]", unitMark[item.unit]?.className ?? "bg-pink-50 text-burgundy-700")}>
          {unitMark[item.unit]?.mark ?? item.unit.slice(0, 2)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 font-semibold first-letter:uppercase md:truncate">{headline}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-grey-500">
            <span>{item.unit}</span>
            <span>{item.kind}</span>
            {ref && <span className="tabular">{ref}</span>}
            <StatusDot status={item.status.tone}>{item.status.label}</StatusDot>
          </p>
          <div className="mt-3 flex items-center justify-between gap-3 md:hidden">
          {amount && <span className="tabular shrink-0 text-right font-semibold text-grey-950">{amount}</span>}
          {item.approvable ? (
            <Button variant="secondary" className="shrink-0 px-4" onClick={onApprove} aria-label={`Approve ${item.kind}, ${item.title}`}>
              Approve
            </Button>
          ) : (
            <Button variant="ghost" className="shrink-0 px-4" aria-label={`Review ${item.kind}, ${item.title}`}>
              Review
            </Button>
          )}
          </div>
        </div>
        <div className="hidden shrink-0 items-center gap-4 md:flex">
          {amount && <span className="tabular shrink-0 text-right font-semibold text-grey-950">{amount}</span>}
          {item.approvable ? (
            <Button variant="secondary" className="shrink-0 px-4" onClick={onApprove} aria-label={`Approve ${item.kind}, ${item.title}`}>
              Approve
            </Button>
          ) : (
            <Button variant="ghost" className="shrink-0 px-4" aria-label={`Review ${item.kind}, ${item.title}`}>
              Review
            </Button>
          )}
        </div>
      </m.div>
    </li>
  );
}

function ConfirmDialog({ item, onCancel, onConfirm }: { item: Omit<NeedsYouItem, "amountKobo"> & { amountKobo?: string }; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  const amount = item.amountKobo ? formatNaira(BigInt(item.amountKobo)) : null;
  const verb = item.kind === "Refund approval" ? `Approve ${amount} refund` : item.kind === "High-value quote" ? `Send ${amount} quote` : "Approve";
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto w-[calc(100%-1.5rem)] max-w-md rounded-card bg-white p-0 text-grey-950 shadow-overlay backdrop:bg-grey-950/40"
    >
      <div className="p-6">
        <h2 id="confirm-title" className="font-sans text-lg font-semibold">
          {verb}?
        </h2>
        <dl className="mt-4 space-y-2 rounded-card bg-porcelain p-4 text-small">
          <div className="flex justify-between gap-4">
            <dt className="text-grey-500">Record</dt>
            <dd className="text-right font-semibold">{item.title.split(" · ")[0]}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-grey-500">Business</dt>
            <dd className="text-right">{item.unit}</dd>
          </div>
          {amount && (
            <div className="flex justify-between gap-4">
              <dt className="text-grey-500">Amount</dt>
              <dd className="tabular text-right font-semibold">{amount}</dd>
            </div>
          )}
        </dl>
        <p className="mt-4 text-small text-grey-700">{item.effect}</p>
        <p className="mt-2 text-micro text-grey-500">Demo: nothing is sent. In production this asks you to confirm it is you if your last sign-in was over 10 minutes ago.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm} autoFocus>
            {verb}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
