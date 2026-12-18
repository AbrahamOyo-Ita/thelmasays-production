import "server-only";
import { DomainError } from "@/lib/db/errors";
import { demoAllowed } from "@/lib/demo";

/** Private file storage behind one small interface (receipts now, job photos and briefs later). */
export interface FileStore {
  readonly kind: "supabase" | "memory";
  put(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** A short-lived link for staff to view a private file. */
  signedUrl(path: string, seconds: number): Promise<string>;
}

const BUCKET = "private-files";

/** Supabase Storage over REST with the service role key (server only, SEC-01). Bucket must be private. */
export function supabaseStore(url: string, serviceKey: string): FileStore {
  const auth = { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey };
  return {
    kind: "supabase",
    async put(path, bytes, contentType) {
      const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${path}`, {
        method: "POST",
        headers: { ...auth, "content-type": contentType, "x-upsert": "false" },
        body: Buffer.from(bytes),
        signal: AbortSignal.timeout(20_000),
      }).catch(() => null);
      if (!res?.ok) throw new DomainError("SERVICE_UNAVAILABLE", "We could not save your file. Try again in a minute.");
    },
    async signedUrl(path, seconds) {
      const res = await fetch(`${url}/storage/v1/object/sign/${BUCKET}/${path}`, {
        method: "POST",
        headers: { ...auth, "content-type": "application/json" },
        body: JSON.stringify({ expiresIn: seconds }),
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      const json = (await res?.json().catch(() => null)) as { signedURL?: string } | null;
      if (!res?.ok || !json?.signedURL) throw new DomainError("SERVICE_UNAVAILABLE", "The file could not be opened. Try again.");
      return `${url}/storage/v1${json.signedURL}`;
    },
  };
}

/** For tests and previews only: files live in memory and vanish on restart. */
export function memoryStore(): FileStore & { files: Map<string, { bytes: Uint8Array; type: string }> } {
  const files = new Map<string, { bytes: Uint8Array; type: string }>();
  return {
    kind: "memory",
    files,
    async put(path, bytes, type) {
      if (files.has(path)) throw new DomainError("VALIDATION_FAILED", "That file already exists.");
      files.set(path, { bytes, type });
    },
    async signedUrl(path) {
      const f = files.get(path);
      if (!f) throw new DomainError("NOT_FOUND", "File not found.");
      return `data:${f.type};base64,${Buffer.from(f.bytes).toString("base64")}`;
    },
  };
}

let preview: ReturnType<typeof memoryStore> | undefined;

export function getFileStore(): FileStore | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return supabaseStore(url, key);
  if (demoAllowed()) return (preview ??= memoryStore());
  return null;
}
