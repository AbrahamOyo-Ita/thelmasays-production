"use client";

import { finishUploadAction, startUploadAction } from "@/app/admin/content/actions";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
export const VIDEO_ACCEPT = "video/mp4,video/webm";

export function kindOf(file: File): "image" | "video" | null {
  if (IMAGE_ACCEPT.split(",").includes(file.type)) return "image";
  if (VIDEO_ACCEPT.split(",").includes(file.type)) return "video";
  return null;
}

export function titleFromFile(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base.charAt(0).toUpperCase() + base.slice(1)).slice(0, 140) || "Untitled";
}

/** Width and height, read in the browser so the server never has to decode the file. */
export function dimensions(file: File): Promise<{ width: number | null; height: number | null }> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const done = (width: number | null, height: number | null) => {
      URL.revokeObjectURL(url);
      resolve({ width, height });
    };
    if (file.type.startsWith("image/")) {
      const img = new Image();
      img.onload = () => done(img.naturalWidth || null, img.naturalHeight || null);
      img.onerror = () => done(null, null);
      img.src = url;
    } else {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => done(v.videoWidth || null, v.videoHeight || null);
      v.onerror = () => done(null, null);
      v.src = url;
    }
  });
}

function put(url: string, headers: Record<string, string>, file: File, onProgress: (p: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? "That file is too large." : "The upload was refused. Try again.")));
    xhr.onerror = () => reject(new Error("The connection dropped during the upload. Try again on a stronger connection."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(file);
  });
}

export type UploadResult = { ok: true; id: string } | { ok: false; message: string };

/** Start (server checks type, size and permission), send the bytes straight to storage, then confirm. */
export async function uploadFile(file: File, meta: { title: string; alt: string | null }, onProgress: (p: number) => void, signal?: AbortSignal): Promise<UploadResult> {
  const kind = kindOf(file);
  if (!kind) return { ok: false, message: "Use a JPEG, PNG, WebP or AVIF image, or an MP4 or WebM video." };
  const dims = await dimensions(file);
  const started = await startUploadAction({ kind, title: meta.title, fileName: file.name, mime: file.type, bytes: file.size });
  if (!started.ok) return { ok: false, message: started.error.message };
  try {
    await put(started.data.target.url, started.data.target.headers, file, onProgress, signal);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "The upload failed. Try again." };
  }
  onProgress(1);
  const finished = await finishUploadAction(started.data.id, { ...dims, alt: meta.alt });
  if (!finished.ok) return { ok: false, message: finished.error.message };
  return { ok: true, id: started.data.id };
}

export function formatBytes(n: number | null): string {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
