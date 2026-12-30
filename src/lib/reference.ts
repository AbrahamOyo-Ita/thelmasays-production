/** FND-ID-02: short human references. Crockford-style alphabet without 0, O, 1, I, L, U. */
export const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

export type RefPrefix = "CC" | "CO" | "EN" | "PR" | "RQ" | "TR" | "HH" | "TK" | "VD" | "JA" | "EM" | "PAY" | "TRF" | "MS";

export function makeReference(prefix: RefPrefix, length = 5, random: (n: number) => Uint8Array = cryptoBytes): string {
  const bytes = random(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    // 30 symbols; 256 % 30 bias is acceptable for display references, uniqueness is enforced by the DB.
    out += REF_ALPHABET[(bytes[i] ?? 0) % REF_ALPHABET.length];
  }
  return `${prefix}-${out}`;
}

function cryptoBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}
