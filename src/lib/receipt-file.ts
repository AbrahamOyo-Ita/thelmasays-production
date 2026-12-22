/** Receipts: JPG, PNG, WebP or PDF up to 4 MB, recognised by their first bytes, never by the name or browser type. */
export const RECEIPT_MAX_BYTES = 4 * 1024 * 1024;

export type ReceiptKind = { ext: "jpg" | "png" | "webp" | "pdf"; type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf" };

export function sniffReceipt(b: Uint8Array): ReceiptKind | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return { ext: "jpg", type: "image/jpeg" };
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: "png", type: "image/png" };
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { ext: "webp", type: "image/webp" };
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return { ext: "pdf", type: "application/pdf" };
  return null;
}

export function checkReceipt(b: Uint8Array): { ok: true; kind: ReceiptKind } | { ok: false; message: string } {
  if (b.byteLength === 0) return { ok: false, message: "Choose a photo or PDF of your receipt." };
  if (b.byteLength > RECEIPT_MAX_BYTES) return { ok: false, message: "That file is over 4 MB. Send a screenshot instead." };
  const kind = sniffReceipt(b);
  if (!kind) return { ok: false, message: "Send a JPG, PNG, WebP or PDF of your receipt." };
  return { ok: true, kind };
}
