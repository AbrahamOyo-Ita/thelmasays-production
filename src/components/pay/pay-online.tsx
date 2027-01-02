"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Opens Paystack's checkout for an invoice. The server decides the amount; `payload` only says which invoice. */
export function PayOnline({ endpoint, payload, label, className, size = "md" }: {
  endpoint: "/api/payments/invoice" | "/api/payments/guest";
  payload: Record<string, string>;
  label: string;
  className?: string;
  size?: "md" | "lg";
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useRef<string | null>(null);

  // Back from checkout with the browser's Back button: the page is restored as it was left, mid-load.
  useEffect(() => {
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) setPending(false);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function pay() {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": (key.current ??= crypto.randomUUID()) },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as { authorizationUrl?: string; error?: { message?: string } } | null;
      if (!response.ok || !data?.authorizationUrl) throw new Error(data?.error?.message);
      window.location.assign(data.authorizationUrl);
    } catch (cause) {
      // A network failure has a technical message; ours are written for the customer.
      const message = cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "";
      setError(message || "We could not open the payment page. Check your connection and try again.");
      key.current = null;
      setPending(false);
    }
  }

  return (
    <div className={className}>
      <Button type="button" size={size} className={size === "lg" ? "w-full" : undefined} onClick={pay} loading={pending} loadingLabel="Opening Paystack">
        {label}
      </Button>
      {error && <p role="alert" className="mt-2 text-small text-danger-700">{error}</p>}
    </div>
  );
}
