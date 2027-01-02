"use client";

import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useEffect } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { OrderResponse } from "@/domain/evt/order-schema";
import type { PublicTicketType } from "@/domain/evt/tickets";
import { cn } from "@/lib/cn";
import { track } from "@/lib/analytics";

type ErrorBody = { error?: { code?: string; message?: string; fields?: Record<string, string> } };
const naira = (kobo: bigint) => `₦${(kobo / 100n).toLocaleString("en-NG")}`;
const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

/**
 * EVT-003/004: choose tickets, name each attendee, then hold for 10 minutes and pay, or confirm at once when free.
 * The total shown here is a preview. The server prices the order from the database and ignores any amount we could send.
 */
export function Checkout({ eventId, eventName, types, eventLeft, accessCode, demo, online = false }: {
  eventId: string; eventName: string; types: PublicTicketType[]; eventLeft: number; accessCode: string | null; demo: boolean;
  /** Card payment is on, so a transfer receipt is not the only way to keep the tickets. */
  online?: boolean;
}) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [names, setNames] = useState<Record<string, { name: string; email: string }[]>>({});
  const [buyer, setBuyer] = useState({ name: "", email: "", phone: "" });
  const [promo, setPromo] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<OrderResponse | null>(null);
  const key = useRef<string | null>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  // Focus after React has committed the success view (a next-frame focus raced the render under load).
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const chosen = types.filter((t) => (qty[t.id] ?? 0) > 0);
  const count = chosen.reduce((n, t) => n + qty[t.id]!, 0);
  const subtotal = useMemo(() => chosen.reduce((n, t) => n + BigInt(t.priceKobo) * BigInt(qty[t.id]!), 0n), [chosen, qty]);

  function setQuantity(t: PublicTicketType, n: number) {
    const max = Math.min(t.perOrderLimit, t.left, eventLeft - count + (qty[t.id] ?? 0));
    const v = Math.max(0, Math.min(n, max));
    setQty((q) => ({ ...q, [t.id]: v }));
    setNames((all) => {
      const cur = all[t.id] ?? [];
      return { ...all, [t.id]: Array.from({ length: v }, (_, i) => cur[i] ?? { name: "", email: "" }) };
    });
    key.current = null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || count === 0) return;
    setPending(true);
    setError(null);
    setFields({});
    key.current ??= crypto.randomUUID();
    const items = chosen.map((t) => ({
      ticketTypeId: t.id,
      attendees: (names[t.id] ?? []).map((a, i) => ({ name: a.name.trim() || (i === 0 && t.id === chosen[0]!.id ? buyer.name : ""), email: a.email })),
    }));
    try {
      const res = await fetch("/api/tickets/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key.current },
        body: JSON.stringify({ eventId, buyerName: buyer.name, email: buyer.email, phone: buyer.phone || undefined, accessCode: accessCode ?? undefined, promoCode: promo || undefined, items }),
      });
      const body = (await res.json().catch(() => ({}))) as OrderResponse & ErrorBody;
      if (res.ok) {
        void track("form_submitted", { form_id: "ticket_order", unit: "events" });
        if (body.payPath && body.status === "reserved") {
          void track("checkout_started", { unit: "events", channel: online ? "card" : "transfer" });
          router.push(`${body.payPath}&open=1`);
          return;
        }
        setDone(body);
        return;
      }
      setError(body.error?.message ?? "We could not reserve your tickets. Try again in a minute.");
      setFields(body.error?.fields ?? {});
      if (res.status !== 409) key.current = null;
    } catch {
      setError("You seem to be offline. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-media bg-porcelain p-8 md:p-10" role="status">
        <p className="eyebrow text-grey-500">You are going</p>
        <h2 ref={doneRef} tabIndex={-1} className="mt-3 font-display text-[2rem] leading-tight outline-none">See you at {eventName}.</h2>
        <p className="mt-3 text-grey-700">
          Your order is <strong className="tabular">{done.reference}</strong>. Your tickets are on their way to <strong>{buyer.email}</strong>. Each one has a QR code to show at the door.
        </p>
        {done.demo && <p className="mt-3 text-small text-grey-500">Demo content: nothing was stored and no email was sent.</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/account/sign-up" className={buttonClass("primary", "md")}>Create an account to keep your tickets</Link>
        </div>
      </div>
    );
  }

  const available = types.filter((t) => t.onSale);
  return (
    <form onSubmit={submit} data-track-form="ticket_order" data-unit="events" className="flex flex-col gap-8" noValidate aria-describedby={error ? "checkout-error" : undefined}>
      <fieldset>
        <legend className="font-display text-[1.375rem]">Choose tickets</legend>
        {available.length === 0 ? (
          <p className="mt-4 rounded-card bg-porcelain p-5 text-grey-700">No tickets are on sale right now.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {available.map((t) => {
              const n = qty[t.id] ?? 0;
              const soldOut = t.left === 0;
              return (
                <li key={t.id} className={cn("flex items-center justify-between gap-4 rounded-card bg-white p-5 ring-1 transition-[box-shadow] duration-200", n ? "ring-2 ring-burgundy-700" : "ring-grey-200")}>
                  <div className="min-w-0">
                    <p className="font-semibold">{t.name}{t.codeOnly && <span className="ml-2 text-micro font-normal text-grey-500">Unlocked by your code</span>}</p>
                    {t.description && <p className="text-small text-grey-700">{t.description}</p>}
                    <p className="tabular mt-1 text-small"><span className="font-semibold">{t.priceKobo === "0" ? "Free" : naira(BigInt(t.priceKobo))}</span>
                      <span className="text-grey-500"> · {soldOut ? "Sold out" : t.left <= 20 ? `${t.left} left` : `Up to ${t.perOrderLimit} per order`}</span></p>
                  </div>
                  {!soldOut && (
                    <div className="flex shrink-0 items-center gap-1" role="group" aria-label={`${t.name} tickets`}>
                      <button type="button" onClick={() => setQuantity(t, n - 1)} disabled={n === 0} aria-label={`One fewer ${t.name}`}
                        className="grid size-11 place-items-center rounded-pill bg-grey-100 text-lg font-semibold disabled:opacity-40">−</button>
                      <output className="tabular w-8 text-center font-semibold" aria-live="polite">{n}</output>
                      <button type="button" onClick={() => setQuantity(t, n + 1)} aria-label={`One more ${t.name}`}
                        className="grid size-11 place-items-center rounded-pill bg-grey-950 text-lg font-semibold text-white disabled:opacity-40"
                        disabled={n >= Math.min(t.perOrderLimit, t.left) || count >= eventLeft}>+</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      {count > 0 && (
        <>
          <fieldset className="flex flex-col gap-5">
            <legend className="mb-2 font-display text-[1.375rem]">Your details</legend>
            <Field id="buyerName" label="Full name" error={fields.buyerName}>
              <Input id="buyerName" autoComplete="name" required maxLength={120} value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} {...err("buyerName", fields.buyerName)} />
            </Field>
            <Field id="email" label="Email" hint="Your tickets arrive here." error={fields.email}>
              <Input id="email" type="email" autoComplete="email" inputMode="email" required value={buyer.email} onChange={(e) => setBuyer({ ...buyer, email: e.target.value })}
                {...(fields.email ? err("email", fields.email) : { "aria-describedby": "email-hint" })} />
            </Field>
            <Field id="phone" label="Phone" optional error={fields.phone}>
              <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" value={buyer.phone} onChange={(e) => setBuyer({ ...buyer, phone: e.target.value })} {...err("phone", fields.phone)} />
            </Field>
          </fieldset>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 font-display text-[1.375rem]">Who is coming</legend>
            <p className="text-small text-grey-500">One name per ticket, as it should appear at the door. Add an email to send someone their own ticket.</p>
            {chosen.flatMap((t) => (names[t.id] ?? []).map((a, i) => {
              const id = `${t.id}-${i}`;
              const first = t.id === chosen[0]!.id && i === 0;
              return (
                <div key={id} className="grid gap-3 rounded-card bg-porcelain p-4 md:grid-cols-2">
                  <Field id={`n-${id}`} label={`${t.name} ${i + 1}: name`} hint={first ? "Leave empty if this is you." : undefined}>
                    <Input id={`n-${id}`} value={a.name} maxLength={120} autoComplete="off"
                      onChange={(e) => setNames((all) => ({ ...all, [t.id]: all[t.id]!.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) }))} />
                  </Field>
                  <Field id={`e-${id}`} label="Their email" optional>
                    <Input id={`e-${id}`} type="email" value={a.email} inputMode="email" autoComplete="off"
                      onChange={(e) => setNames((all) => ({ ...all, [t.id]: all[t.id]!.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)) }))} />
                  </Field>
                </div>
              );
            }))}
          </fieldset>

          <div className="rounded-card bg-white p-5 ring-1 ring-grey-200">
            <Field id="promo" label="Promo code" optional>
              <Input id="promo" value={promo} onChange={(e) => { setPromo(e.target.value.toUpperCase()); key.current = null; }} maxLength={24} autoComplete="off" className="uppercase" />
            </Field>
            <dl className="mt-5 flex items-end justify-between gap-4 border-t hairline pt-5">
              <dt className="text-small text-grey-500">{count} {count === 1 ? "ticket" : "tickets"}{promo ? ", before your code" : ""}</dt>
              <dd className="tabular text-[1.75rem] leading-none font-semibold">{subtotal === 0n ? "Free" : naira(subtotal)}</dd>
            </dl>
          </div>

          {error && <p id="checkout-error" role="alert" className="rounded-input bg-danger-50 px-4 py-3 text-small text-danger-700">{error}</p>}
          <div className="flex flex-col gap-3">
            <Button type="submit" size="lg" loading={pending}>{subtotal === 0n ? `Get my ${count === 1 ? "ticket" : "tickets"}` : `Hold my ${count === 1 ? "ticket" : "tickets"} and pay`}</Button>
            {subtotal > 0n && <p className="text-small text-grey-500">We hold your tickets for 10 minutes while you pay{online ? " by card, USSD or bank transfer." : " by bank transfer. Once your receipt is uploaded they stay yours while we check."}</p>}
            {demo && <p className="text-small text-grey-500">Demo content: nothing is stored or charged.</p>}
          </div>
        </>
      )}
    </form>
  );
}
