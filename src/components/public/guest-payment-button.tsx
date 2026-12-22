"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function GuestPaymentButton({ reference, token, invoiceId, label }: { reference: string; token: string; invoiceId: string; label: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useRef<string | null>(null);
  async function pay() {
    setPending(true); setError(null);
    try {
      const response = await fetch("/api/payments/guest", {
        method: "POST", headers: { "content-type": "application/json", "Idempotency-Key": (key.current ??= crypto.randomUUID()) },
        body: JSON.stringify({ reference, token, invoiceId, channel: "bank_transfer" }),
      });
      const data = await response.json() as { authorizationUrl?: string; error?: { message?: string } };
      if (!response.ok || !data.authorizationUrl) throw new Error(data.error?.message ?? "Payment could not start.");
      window.location.assign(data.authorizationUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Payment could not start. Try again.");
      setPending(false);
    }
  }
  return <div><Button type="button" onClick={pay} loading={pending}>{label}</Button>
    {error && <p role="alert" className="mt-2 text-small text-danger-700">{error}</p>}</div>;
}
