import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DomainError } from "@/lib/db/errors";
import { databaseConfigured, withTx } from "@/lib/db/server";
import { demoAllowed } from "@/lib/demo";
import { hashGuestToken } from "@/lib/guest-token";
import { errorResponse, idempotencyKey, requestIdFrom } from "@/lib/http";
import { sniffReceipt } from "@/lib/receipt-file";
import { getFileStore } from "@/lib/storage";

const MAX_FILE = 10 * 1024 * 1024;

/** ENG-101: upload one checked file to the private storage interface for an authorised brief. */
export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const key = idempotencyKey(request);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE + 64 * 1024) {
      throw new DomainError("VALIDATION_FAILED", "That file is over 10 MB. Choose a smaller file.");
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const reference = String(form?.get("reference") ?? "").toUpperCase();
    const token = String(form?.get("token") ?? "");
    if (!(file instanceof File) || !/^PR-[2-9A-Z]{5}$/.test(reference)) {
      throw new DomainError("VALIDATION_FAILED", "Choose a file for your production brief.");
    }
    if (file.size < 1 || file.size > MAX_FILE) {
      throw new DomainError("VALIDATION_FAILED", "Choose a file under 10 MB.");
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = sniffReceipt(bytes);
    if (!kind) throw new DomainError("VALIDATION_FAILED", "Choose a PDF, JPG, PNG or WebP file.");
    const filename = file.name.replace(/[\\/\0]/g, "").slice(0, 200) || `brief-file.${kind.ext}`;
    if (!databaseConfigured() && demoAllowed()) {
      if (token !== "demo") throw new DomainError("NOT_FOUND", "Brief link not found.");
      return NextResponse.json({ fileId: randomUUID(), demo: true },
        { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
    }
    const tokenHash = hashGuestToken(token);
    if (!tokenHash) throw new DomainError("NOT_FOUND", "Brief link not found.");
    const enquiryId = await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        `select e.id from crm.enquiries e join core.guest_tokens t on t.record_id=e.id
         where e.reference=$1 and t.record_type='enquiry' and t.token_hash=$2
           and t.revoked_at is null and t.expires_at>now() and e.status<>'spam'
           and e.business_unit_id=(select id from core.business_units where slug='productions')`,
        [reference, tokenHash],
      );
      return rows[0]?.id ?? null;
    });
    if (!enquiryId) throw new DomainError("NOT_FOUND", "Brief link not found.");
    const digest = createHash("sha256").update(bytes).digest("hex");
    const path = `production-briefs/${enquiryId}/${key}-${digest.slice(0, 16)}.${kind.ext}`;
    const existing = await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ id: string; storage_path: string; filename: string; size_bytes: number }>(
        "select id,storage_path,filename,size_bytes from ops.production_brief_files where idempotency_key=$1", [key]);
      if (rows[0]) return { file: rows[0], count: 0 };
      const count = await tx.query<{ n: number }>(
        "select count(*)::int n from ops.production_brief_files where enquiry_id=$1", [enquiryId]);
      return { file: null, count: count.rows[0]!.n };
    });
    if (existing.file) {
      if (existing.file.storage_path !== path || existing.file.filename !== filename || existing.file.size_bytes !== file.size) {
        throw new DomainError("IDEMPOTENCY_CONFLICT", "This upload key belongs to another file.");
      }
      return NextResponse.json({ fileId: existing.file.id, demo: false },
        { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
    }
    if (existing.count >= 5) throw new DomainError("VALIDATION_FAILED", "This brief already has five files.");
    const store = getFileStore();
    if (!store) throw new DomainError("SERVICE_UNAVAILABLE", "File uploads are unavailable just now. Try again later.");
    try { await store.put(path, bytes, kind.type); }
    catch (error) {
      // A retry may reach storage after its first request saved the bytes but before DB metadata committed.
      await store.signedUrl(path, 30).catch(() => { throw error; });
    }
    const fileId = await withTx({ kind: "service" }, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "select ops.fn_attach_production_file($1,$2,$3,$4,$5,$6) id",
        [enquiryId, path, filename, kind.type, file.size, key],
      );
      return rows[0]!.id;
    });
    return NextResponse.json({ fileId, demo: false },
      { headers: { "x-request-id": requestId, "cache-control": "no-store" } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
