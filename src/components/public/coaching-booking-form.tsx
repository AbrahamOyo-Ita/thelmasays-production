"use client";

import Link from "@/components/ui/link";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { RadioCard } from "@/components/ui/radio-card";
import { formatNaira } from "@/lib/money";
import type { CoachingSessionType } from "@/domain/ops/coaching";
import { availableCoachingSlots, reserveCoachingSlot, payForCoaching, requestCoachingEnquiry } from "@/app/(public)/services/coaching/actions";
import { track } from "@/lib/analytics";

const dateTime = new Intl.DateTimeFormat("en-NG", {
  timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
});

export function CoachingBookingForm({ types }: { types: CoachingSessionType[] }) {
  const [typeId, setTypeId] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [hold, setHold] = useState<{ reservationId: string; expiresAt: string } | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [checkoutKey, setCheckoutKey] = useState(() => crypto.randomUUID());
  const [enquiryReference, setEnquiryReference] = useState("");
  const [enquiryStatusPath, setEnquiryStatusPath] = useState("");
  const type = types.find((item) => item.id === typeId);

  useEffect(() => {
    if (!hold) return;
    const tick = () => setRemaining(Math.max(0, Math.ceil((new Date(hold.expiresAt).getTime() - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [hold]);

  async function chooseType(id: string) {
    setTypeId(id);
    setSlots([]);
    setSelectedSlot("");
    setHold(null);
    setMessage("");
    setEnquiryReference("");
    setCheckoutKey(crypto.randomUUID());
    const next = types.find((item) => item.id === id);
    if (!next || next.enquiry_only || next.fee_kobo === null) return;
    setBusy(true);
    const result = await availableCoachingSlots({ typeId: id, after: new Date().toISOString() });
    if (result.ok) setSlots(result.slots);
    else setMessage(result.message);
    setBusy(false);
  }

  async function chooseSlot(slot: string) {
    setBusy(true);
    setMessage("");
    const result = await reserveCoachingSlot({ typeId, startsAt: slot, idempotencyKey: crypto.randomUUID() });
    if (result.ok) {
      setSelectedSlot(slot);
      setHold({ reservationId: result.reservationId, expiresAt: result.expiresAt });
    } else {
      setMessage(result.message);
      const refreshed = await availableCoachingSlots({ typeId, after: new Date().toISOString() });
      if (refreshed.ok) setSlots(refreshed.slots);
    }
    setBusy(false);
  }

  async function pay() {
    if (!hold || !type) return;
    if (remaining <= 0) {
      setMessage("Your reservation expired. Choose another time.");
      setHold(null);
      return;
    }
    setBusy(true);
    setMessage("");
    const result = await payForCoaching({ typeId, reservationId: hold.reservationId,
      name, email, phone: phone || undefined, idempotencyKey: checkoutKey });
    if (result.ok) {
      void track("checkout_started", { unit: "coaching", channel: "card" });
      window.location.assign(result.authorizationUrl);
    }
    else { setMessage(result.message); setBusy(false); }
  }

  async function enquire() {
    setBusy(true);
    setMessage("");
    const result = await requestCoachingEnquiry({ typeId, name, email, phone: phone || undefined,
      idempotencyKey: checkoutKey });
    if (result.ok) {
      void track("form_submitted", { form_id: "coaching_booking", unit: "coaching" });
      setEnquiryReference(result.reference);
      setEnquiryStatusPath(result.statusPath);
    }
    else setMessage(result.message);
    setBusy(false);
  }

  if (types.length === 0) return (
    <div className="rounded-card bg-grey-100 p-6 text-grey-700">
      Session bookings will appear here when Thelma publishes her session types and availability.
    </div>
  );

  return <div className="space-y-8">
    <div>
      <h2 className="font-display text-h3">Choose a session</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {types.map((session) => <RadioCard key={session.id} name="session" value={session.id}
          checked={typeId === session.id} onChange={chooseType} title={session.name}
          description={`${session.duration_minutes} minutes · ${session.mode === "virtual" ? "Online" : "In person"}${session.description ? ` · ${session.description}` : ""}`}
          meta={session.enquiry_only ? "Ask about this session" : session.fee_kobo === null ? "Price to be confirmed" : formatNaira(BigInt(session.fee_kobo))} />)}
      </div>
    </div>
    {type && !type.enquiry_only && type.fee_kobo !== null && !hold && <div>
      <h2 className="font-display text-h3">Choose a time</h2>
      <p className="mt-2 text-small text-grey-600">Times shown in West Africa Time.</p>
      {slots.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {slots.map((slot) => <Button key={slot} type="button" variant="secondary" disabled={busy}
          onClick={() => chooseSlot(slot)}>{dateTime.format(new Date(slot))}</Button>)}
      </div> : <p className="mt-4 text-grey-700">{busy ? "Checking open times…" : "No open times are available yet. Please check back later."}</p>}
    </div>}
    {hold && type && <form data-track-form="coaching_booking" data-unit="coaching" className="space-y-5 rounded-card bg-grey-100 p-6" onSubmit={(event) => { event.preventDefault(); void pay(); }}>
      <div>
        <h2 className="font-display text-h3">Your details</h2>
        <p className="mt-2 text-grey-700">{dateTime.format(new Date(selectedSlot))}. Your time is reserved for <strong aria-live="polite">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</strong>.</p>
      </div>
      <Field id="coaching-name" label="Full name"><Input id="coaching-name" required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field id="coaching-email" label="Email"><Input id="coaching-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
      <Field id="coaching-phone" label="Phone" optional><Input id="coaching-phone" type="tel" autoComplete="tel" placeholder="+234…" value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
      {type.prep_notes && <p className="text-small text-grey-700">{type.prep_notes}</p>}
      {type.cancellation_policy && <p className="text-small text-grey-700">{type.cancellation_policy}</p>}
      <Button type="submit" loading={busy} disabled={remaining <= 0}>Pay {formatNaira(BigInt(type.fee_kobo!))} and book</Button>
      {remaining <= 0 && <p role="status">Your reservation expired. Choose another time.</p>}
    </form>}
    {type?.enquiry_only && (enquiryReference ?
      <div role="status" className="rounded-card bg-grey-100 p-6 text-grey-950">
        <p>Your enquiry was sent. Keep reference <strong>{enquiryReference}</strong> for follow-up.</p>
        <p className="mt-2 text-small text-grey-700">Keep this link: it works for 90 days and only for you.</p>
        <ButtonLink href={enquiryStatusPath} className="mt-5" arrow>Track my enquiry</ButtonLink>
      <p className="mt-4 text-small text-grey-700"><Link href="/account/sign-up" className="inline-link">Create a free account</Link> with the same email to keep every request in one place.</p>
      </div> :
      <form data-track-form="coaching_booking" data-unit="coaching" className="space-y-5 rounded-card bg-grey-100 p-6" onSubmit={(event) => { event.preventDefault(); void enquire(); }}>
        <div><h2 className="font-display text-h3">Ask about this session</h2>
          <p className="mt-2 text-grey-700">We will contact you about availability and price.</p></div>
        <Field id="coaching-enquiry-name" label="Full name"><Input id="coaching-enquiry-name" required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field id="coaching-enquiry-email" label="Email"><Input id="coaching-enquiry-email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
        <Field id="coaching-enquiry-phone" label="Phone" optional><Input id="coaching-enquiry-phone" type="tel" autoComplete="tel" placeholder="+234…" value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
        <Button type="submit" loading={busy}>Send enquiry</Button>
      </form>)}
    {message && <p role="alert" className="text-danger-700">{message}</p>}
  </div>;
}
