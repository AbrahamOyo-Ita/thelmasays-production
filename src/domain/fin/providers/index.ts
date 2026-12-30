import "server-only";
import { FakeProvider } from "./fake";
import { PaystackProvider } from "./paystack";
import type { PaymentProvider } from "./types";
import { deployEnv } from "@/lib/deploy-env";

let cached: PaymentProvider | undefined;

/** Paystack whenever a secret key is configured. The fake provider is allowed only outside production. */
export function getPaymentProvider(): PaymentProvider | null {
  if (cached) return cached;
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (key) cached = new PaystackProvider(key);
  else if (process.env.PAYMENTS_PROVIDER === "fake" && deployEnv() !== "production") cached = new FakeProvider();
  return cached ?? null;
}

export type { PaymentProvider } from "./types";
