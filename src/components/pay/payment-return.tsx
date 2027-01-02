"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

const COPY = {
  paid: { tone: "bg-success-50 text-success-700", title: "Payment confirmed. Thank you.", text: "Your receipt is on its way to your email." },
  checking: { tone: "bg-info-50 text-info-700", title: "We are confirming your payment.", text: "This usually takes under a minute. Do not pay again. We email you as soon as it clears." },
  failed: { tone: "bg-danger-50 text-danger-700", title: "That payment did not go through.", text: "Your bank declined it. Try again, or pay another way." },
  review: { tone: "bg-warning-50 text-warning-700", title: "We have your payment and a person is checking it.", text: "Do not pay again. Message us with your reference and we will sort it out." },
} as const;

/** What happened at Paystack, as the server verified it. While it is still clearing, the page checks again a few times. */
export function PaymentReturn({ result, reference }: { result: keyof typeof COPY; reference: string }) {
  const router = useRouter();
  const tries = useRef(0);
  useEffect(() => {
    if (result !== "checking") return;
    const timer = setInterval(() => {
      if (++tries.current > 6) clearInterval(timer);
      else router.refresh();
    }, 5_000);
    return () => clearInterval(timer);
  }, [result, router]);
  const c = COPY[result];
  return (
    <div role="status" className={`mt-6 rounded-card p-4 text-small ${c.tone}`}>
      <p className="font-semibold">{c.title}</p>
      <p className="mt-1">{c.text} Reference <span className="tabular">{reference}</span>.</p>
    </div>
  );
}
