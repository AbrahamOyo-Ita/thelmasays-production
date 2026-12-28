import type { Metadata } from "next";
import { TrackEvent } from "@/components/analytics";
import { ButtonLink } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/labels";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = { title: "Payment received", robots: { index: false, follow: false } };

/**
 * Where Paystack sends a customer after card checkout (callback URL). The query carries only Paystack's reference.
 * Nothing here is trusted: money is confirmed by the webhook and Verify Transaction (CLAUDE.md rule 6), so this page
 * never shows a status it cannot know. It says what happens next and where to look.
 */
export default async function PaymentReturnPage({ searchParams }: { searchParams: Promise<{ reference?: string; trxref?: string }> }) {
  const q = await searchParams;
  const raw = q.reference ?? q.trxref ?? "";
  const reference = /^[A-Z0-9-]{4,40}$/i.test(raw) ? raw.toUpperCase() : null;
  return (
    <section className="container-x pt-10 pb-[var(--section-y)] md:pt-20">
      <TrackEvent event="checkout_returned" props={{ unit: "site", outcome_claimed: reference ? "success" : "unknown" }} />
      <div className="mx-auto max-w-2xl rounded-media bg-pink-50 p-8 md:p-12">
        <SectionLabel>Payment</SectionLabel>
        <h1 className="mt-6 text-h1 text-grey-950">
          Thank you. We are <em className="serif-em">confirming it.</em>
        </h1>
        <p className="mt-6 text-lead text-pretty text-grey-700">
          Paystack has sent us your payment. We check it with them before anything is marked paid, which usually takes under a minute. Your
          confirmation comes by email as soon as it clears.
        </p>
        {reference && (
          <p className="mt-6 text-grey-700">
            Your payment reference is <strong className="tabular text-grey-950">{reference}</strong>. Keep it if you need to contact us.
          </p>
        )}
        <div className="mt-10 flex flex-wrap gap-3">
          <ButtonLink href="/account" size="lg" arrow>
            See my account
          </ButtonLink>
          <ButtonLink href={whatsappLink(reference ? `Hello, I paid with reference ${reference}.` : "Hello, I just made a payment.")} size="lg" variant="secondary">
            Message us on WhatsApp
          </ButtonLink>
        </div>
        <p className="mt-8 text-small text-grey-500">No email within the hour? Message us with your reference and we will check it for you.</p>
      </div>
    </section>
  );
}
