"use client";

import { m, useMotionValue, useTransform, type PanInfo } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { TodayNeedsYou } from "@/domain/rpt/today-types";
import type { DecideResult } from "@/app/admin/(app)/actions";
import { StatusBadge } from "@/components/ui/labels";
import { Button, buttonClass } from "@/components/ui/button";
import { formatNaira } from "@/lib/money";

/** Swipe right to approve where allowed (PRD §14). Every approval goes through a confirm dialog that restates object, amount and effect. */
type Item = TodayNeedsYou;

/**
 * Live: approval calls `decide` (a server action that re-checks permission, re-auth and state). Demo: nothing is sent,
 * and the dialog says so.
 */
export function NeedsYou({ items: initial, decide }: { items: Item[]; decide?: (id: string) => Promise<DecideResult> }) {
  const [items, setItems] = useState(initial);
  const [confirm, setConfirm] = useState<Item | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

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
      <ul className="space-y-2">
        {items.map((it) => (
          <Row key={it.id} item={it} onApprove={() => setConfirm(it)} />
        ))}
      </ul>
      {confirm && (
        <ConfirmDialog
          item={confirm}
          demo={!decide}
          pending={pending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const it = confirm;
            if (!decide) {
              setItems((xs) => xs.filter((x) => x.id !== it.id));
              setToast(`Approved (demo). ${it.kind} for ${it.title.split(" · ")[0]}.`);
              setConfirm(null);
              return;
            }
            start(async () => {
              const res = await decide(it.id);
              setConfirm(null);
              setToast(res.message);
              if (res.ok) setItems((xs) => xs.filter((x) => x.id !== it.id));
              else if (res.reauth) router.push(res.reauth);
            });
          }}
        />
      )}
      <div aria-live="polite" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 lg:bottom-4 lg:left-auto lg:w-96">
        {toast && <p className="rounded-card bg-grey-950 px-4 py-3 text-small text-white">{toast}</p>}
      </div>
    </>
  );
}

function Row({ item, onApprove }: { item: Item; onApprove: () => void }) {
  const x = useMotionValue(0);
  const bg = useTransform(x, [0, 96], ["rgba(233,245,238,0)", "rgba(233,245,238,1)"]);
  const amount = item.amountKobo ? formatNaira(BigInt(item.amountKobo)) : null;
  return (
    <li className="relative overflow-hidden rounded-card">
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
        className="relative flex items-start gap-3 bg-pink-50 p-4"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-micro font-semibold text-grey-500">
              {item.kind} · {item.unit}
            </span>
          </div>
          <p className="mt-1 truncate font-semibold">{item.title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status.tone}>{item.status.label}</StatusBadge>
            {amount && <span className="tabular text-small font-semibold text-grey-950">{amount}</span>}
          </div>
        </div>
        {item.approvable ? (
          <Button variant="secondary" className="shrink-0 px-4" onClick={onApprove} aria-label={`Approve ${item.kind}, ${item.title}`}>
            Approve
          </Button>
        ) : (
          item.href && (
            <Link href={item.href} className={buttonClass("ghost", "md", "shrink-0 px-4")} aria-label={`Review ${item.kind}, ${item.title}`}>
              Review
            </Link>
          )
        )}
      </m.div>
    </li>
  );
}

function ConfirmDialog({ item, demo, pending, onCancel, onConfirm }: { item: Item; demo: boolean; pending: boolean; onCancel: () => void; onConfirm: () => void }) {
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
        {demo && <p className="mt-2 text-micro text-grey-500">Demo: nothing is sent. When live, you confirm it is you if your last sign-in was over 10 minutes ago.</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onConfirm} autoFocus loading={pending}>
            {verb}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
