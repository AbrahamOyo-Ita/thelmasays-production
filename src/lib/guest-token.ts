import { createHash, randomBytes } from "node:crypto";

/**
 * FND-ID-02 / SEC-06 (D-031). A guest link carries a random 256-bit token. Only its SHA-256 hash is stored,
 * scoped to one record, so a leaked database row cannot open anything and the token cannot be forged.
 */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function newGuestToken(): { token: string; hash: Buffer } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashGuestToken(token)! };
}

/** Null for anything that is not a well-formed token, so junk never reaches the database. */
export function hashGuestToken(token: string | undefined | null): Buffer | null {
  if (!token || !TOKEN.test(token)) return null;
  return createHash("sha256").update(token).digest();
}

export function guestStatusPath(reference: string, token: string): string {
  return `/r/${encodeURIComponent(reference)}?t=${encodeURIComponent(token)}`;
}

export function guestInvoicePath(number: string, token: string): string {
  return `/pay/${encodeURIComponent(number)}?t=${encodeURIComponent(token)}`;
}
