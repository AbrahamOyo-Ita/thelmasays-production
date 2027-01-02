import "server-only";
import { FakeProvider } from "./fake";
import { PaystackProvider } from "./paystack";
import type { PaymentProvider } from "./types";
import { deployEnv } from "@/lib/deploy-env";

let cached: PaymentProvider | null | undefined;

/**
 * Paystack whenever a secret key is configured. Null means the site takes bank transfers only.
 * A test key on the live site is refused: Paystack's test cards are public, so anyone could "pay" and get a real ticket.
 * PAYSTACK_ALLOW_TEST=1 lifts that for a supervised demo (pages then say "Test mode"). A malformed key must never take the
 * pay page down with it, so it is reported and treated as no key. The fake provider never runs in production.
 */
export function resolvePaymentProvider(env: Record<string, string | undefined>): PaymentProvider | null {
  // LIVE_SITE too: a host may expose its own deployment variables to the build only.
  const production = deployEnv(env) === "production" || env.LIVE_SITE === "1";
  const key = env.PAYSTACK_SECRET_KEY?.trim();
  if (key) {
    try {
      const provider = new PaystackProvider(key, fetch, env.PAYSTACK_WEBHOOK_SECRET);
      if (provider.testMode && production && env.PAYSTACK_ALLOW_TEST !== "1") {
        console.error("Card payments are off: PAYSTACK_SECRET_KEY is a test key on the live site");
        return null;
      }
      return provider;
    } catch {
      console.error("Card payments are off: PAYSTACK_SECRET_KEY is not a Paystack secret key");
      return null;
    }
  }
  return env.PAYMENTS_PROVIDER === "fake" && !production ? new FakeProvider() : null;
}

export function getPaymentProvider(): PaymentProvider | null {
  if (cached === undefined) cached = resolvePaymentProvider(process.env);
  return cached;
}

export type { PaymentProvider } from "./types";
