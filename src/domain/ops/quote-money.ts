/** Integer kobo only. The database repeats these guards when it snapshots a quote. */
export type QuoteLineAmount = { quantity: number; unitPriceKobo: bigint };
export type DepositRule = { mode: "none" } | { mode: "percentage"; percent: number } | { mode: "fixed"; amountKobo: bigint };

export function quoteTotal(lines: readonly QuoteLineAmount[]): bigint {
  return lines.reduce((sum, line) => {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.unitPriceKobo < 0n) {
      throw new RangeError("Use a positive whole quantity and a non-negative kobo price.");
    }
    return sum + BigInt(line.quantity) * line.unitPriceKobo;
  }, 0n);
}

export function depositFor(totalKobo: bigint, rule: DepositRule): bigint {
  if (totalKobo < 0n) throw new RangeError("Quote total cannot be negative.");
  if (rule.mode === "none") return 0n;
  if (rule.mode === "fixed") {
    if (rule.amountKobo < 0n || rule.amountKobo > totalKobo) throw new RangeError("Fixed deposit exceeds the quote.");
    return rule.amountKobo;
  }
  if (!Number.isInteger(rule.percent) || rule.percent < 0 || rule.percent > 100) throw new RangeError("Percent must be 0 to 100.");
  return (totalKobo * BigInt(rule.percent) + 99n) / 100n;
}

/** Parse human-entered naira at the server edge. Never pass a float into money arithmetic. */
export function parseNairaInput(value: string): bigint {
  const cleaned = value.trim().replace(/,/g, "");
  if (!/^(0|[1-9][0-9]*)(\.[0-9]{1,2})?$/.test(cleaned)) throw new RangeError("Enter a naira amount with up to two decimal places.");
  const [whole, fraction = ""] = cleaned.split(".");
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0") || "0");
}
