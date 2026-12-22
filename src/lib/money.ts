/** Money is always bigint kobo at rest and an integer kobo in payloads. Format only at the edge. */
export type Kobo = bigint;

export const KOBO_PER_NAIRA = 100n;

export function nairaToKobo(naira: number | bigint): Kobo {
  if (typeof naira === "number") {
    if (!Number.isSafeInteger(naira)) throw new RangeError("Naira input must be a whole number");
    return BigInt(naira) * KOBO_PER_NAIRA;
  }
  return naira * KOBO_PER_NAIRA;
}

/** ₦185,000 or ₦185,000.50. Never use floats for arithmetic; this only formats. */
export function formatNaira(kobo: Kobo, opts: { showKobo?: boolean } = {}): string {
  const negative = kobo < 0n;
  const abs = negative ? -kobo : kobo;
  const naira = abs / KOBO_PER_NAIRA;
  const rem = abs % KOBO_PER_NAIRA;
  const whole = naira.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = opts.showKobo || rem !== 0n ? `.${rem.toString().padStart(2, "0")}` : "";
  return `${negative ? "-" : ""}₦${whole}${fraction}`;
}

/** Percentage deposit, rounded up to the next kobo so the deposit is never short. */
export function percentageOf(kobo: Kobo, percent: number): Kobo {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new RangeError("percent must be 0..100");
  const num = kobo * BigInt(percent);
  return num % 100n === 0n ? num / 100n : num / 100n + 1n;
}

/**
 * Parses what a person types for an amount in naira ("60000", "₦60,000", "60,000.50") into kobo.
 * Null for anything else. String arithmetic only: no floats touch money.
 */
export function parseNairaInput(input: string): Kobo | null {
  const s = input.trim().replace(/^₦|^NGN\s*/i, "").replace(/,/g, "").trim();
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const kobo = BigInt(m[1]!) * KOBO_PER_NAIRA + BigInt((m[2] ?? "").padEnd(2, "0") || "0");
  return kobo > 0n ? kobo : null;
}
