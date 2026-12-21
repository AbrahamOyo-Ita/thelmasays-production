/** REC-103: CVs are PDF or DOCX up to 5 MB, recognised by their bytes, never by the name or the browser's type. */
export const CV_MAX_BYTES = 5 * 1024 * 1024;
export type CvKind = { ext: "pdf" | "docx"; type: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };

export function sniffCv(b: Uint8Array): CvKind | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return { ext: "pdf", type: "application/pdf" };
  if (at(0, 0x50, 0x4b, 0x03, 0x04)) {
    // A DOCX is a zip whose entries include word/. Look in the first 64 KB of names.
    const head = Buffer.from(b.subarray(0, Math.min(b.byteLength, 65536))).toString("latin1");
    if (head.includes("word/")) return { ext: "docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
  }
  return null;
}

export function checkCv(b: Uint8Array): { ok: true; kind: CvKind } | { ok: false; message: string } {
  if (b.byteLength === 0) return { ok: false, message: "Attach your CV as a PDF or Word file." };
  if (b.byteLength > CV_MAX_BYTES) return { ok: false, message: "Your CV is over 5 MB. Save it as a smaller PDF and try again." };
  const kind = sniffCv(b);
  if (!kind) return { ok: false, message: "Attach your CV as a PDF or Word (.docx) file." };
  return { ok: true, kind };
}
