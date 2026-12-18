/**
 * FND-ID-07: normalise Nigerian phone input to E.164.
 * Accepts 080..., 0803 123 4567, +234 80..., 234 80..., 2340803... and other valid E.164 numbers.
 */
export type PhoneResult = { ok: true; e164: string } | { ok: false; reason: "EMPTY" | "INVALID" };

const NG_MOBILE_PREFIX = /^[789][01]\d{8}$/; // 70x, 80x, 81x, 90x, 91x... (10 digits after country code)

export function normalizeNgPhone(input: string): PhoneResult {
  const raw = input.trim();
  if (!raw) return { ok: false, reason: "EMPTY" };
  if (/[^\d\s+().-]/.test(raw)) return { ok: false, reason: "INVALID" };
  const hasPlus = raw.startsWith("+");
  let digits = raw.replace(/\D/g, "");

  if (hasPlus && !digits.startsWith("234")) {
    // Foreign number: accept valid E.164 length.
    return digits.length >= 8 && digits.length <= 15 ? { ok: true, e164: `+${digits}` } : { ok: false, reason: "INVALID" };
  }
  if (digits.startsWith("234")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!NG_MOBILE_PREFIX.test(digits)) return { ok: false, reason: "INVALID" };
  return { ok: true, e164: `+234${digits}` };
}

/** +2348031234567 to 0803 123 4567 for display. */
export function formatNgPhone(e164: string): string {
  if (!e164.startsWith("+234") || e164.length !== 14) return e164;
  const local = `0${e164.slice(4)}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}
