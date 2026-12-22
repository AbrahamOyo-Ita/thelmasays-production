import "server-only";
import { createClient } from "@supabase/supabase-js";
import { DomainError } from "@/lib/db/errors";

export interface JobPhotoStorage {
  upload(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** Private bucket; only the server's service key can upload or delete. */
export function getJobPhotoStorage(): JobPhotoStorage {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new DomainError("SERVICE_UNAVAILABLE", "Photo storage is not connected yet. Ask a manager for a photo waiver.");
  const client = createClient(url, key, { auth: { persistSession: false } });
  const bucket = "job-evidence";
  return {
    async upload(path, bytes, contentType) {
      const { error } = await client.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
      if (error) throw new DomainError("SERVICE_UNAVAILABLE", "Photo upload failed. Check that the private job-evidence bucket exists.");
    },
    async remove(path) { await client.storage.from(bucket).remove([path]); },
  };
}

export class FakeJobPhotoStorage implements JobPhotoStorage {
  readonly files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  async upload(key: string, bytes: Uint8Array, contentType: string) { this.files.set(key, { bytes, contentType }); }
  async remove(key: string) { this.files.delete(key); }
}
