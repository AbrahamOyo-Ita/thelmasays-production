import qrcode from "qrcode-generator";

/** A QR code as one SVG path (dark modules), for crisp printing and screens. Level M survives a cracked phone screen. */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  }
  return { size: n, d };
}

/**
 * The same code as a GIF, for email: Gmail and Outlook do not show inline SVG or data: images, so tickets in email
 * load the QR from /api/tickets/qr/[token]. Cell 8 px plus a 4-cell quiet zone stays sharp at 184 px on retina screens.
 */
export function qrGif(text: string): Buffer {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const url = qr.createDataURL(8, 32);
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
}
