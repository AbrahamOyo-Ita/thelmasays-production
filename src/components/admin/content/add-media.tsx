"use client";

import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { parseVideoUrl, providerLabel } from "@/domain/cms/video-url";
import { addEmbedAction } from "@/app/admin/content/actions";
import { IMAGE_ACCEPT, VIDEO_ACCEPT, formatBytes, kindOf, titleFromFile, uploadFile } from "./upload";
import { Notice } from "./ui";

/** WEB-015: paste a YouTube, TikTok or Facebook link. The provider is recognised as you type. */
export function VideoLinkForm({ onAdded, autoFocus }: { onAdded: (id: string) => void; autoFocus?: boolean }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = url.trim() ? parseVideoUrl(url) : null;
  const detected = parsed?.ok ? `${providerLabel(parsed.provider)} video found${parsed.orientation === "portrait" ? " (vertical)" : ""}.` : parsed?.reason === "needs_resolve" ? `${providerLabel(parsed.provider)} share link. We will open it to find the video.` : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!parsed || (!parsed.ok && parsed.reason !== "needs_resolve")) {
      setError(parsed && !parsed.ok && "message" in parsed ? parsed.message : "Paste a YouTube, TikTok or Facebook video link.");
      return;
    }
    setBusy(true);
    const r = await addEmbedAction({ url, title: title || undefined });
    setBusy(false);
    if (!r.ok) setError(r.error.fields?.url ?? r.error.message);
    else onAdded(r.data.id);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <Field id={`${id}-url`} label="Video link" hint={detected ?? "From YouTube, TikTok or Facebook. Copy it from the Share button."} error={error ?? undefined}>
        <Input
          id={`${id}-url`}
          type="url"
          inputMode="url"
          autoFocus={autoFocus}
          placeholder="https://www.youtube.com/watch?v=..."
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError(null);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-url-error` : `${id}-url-hint`}
        />
      </Field>
      <Field id={`${id}-title`} label="Title" optional hint="Leave empty to use the video's own title (YouTube and TikTok).">
        <Input id={`${id}-title`} value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" loading={busy} loadingLabel="Adding video" disabled={!url.trim()}>
          Add video
        </Button>
      </div>
    </form>
  );
}

type Pending = { file: File; kind: "image" | "video"; title: string; alt: string; progress: number; error: string | null; done: boolean };

/** WEB-010: choose or drop files, name them, describe images, then upload with progress. */
export function UploadForm({ accept, onUploaded, multiple = true }: { accept: "image" | "video" | "any"; onUploaded: (ids: string[]) => void; multiple?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Pending[]>([]);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState<string | null>(null);
  const acceptAttr = accept === "image" ? IMAGE_ACCEPT : accept === "video" ? VIDEO_ACCEPT : `${IMAGE_ACCEPT},${VIDEO_ACCEPT}`;

  function add(files: FileList | File[]) {
    setRejected(null);
    const next: Pending[] = [];
    for (const file of Array.from(files)) {
      const kind = kindOf(file);
      if (!kind || (accept !== "any" && kind !== accept)) {
        setRejected(`${file.name} is not a supported ${accept === "any" ? "file" : accept}. Use ${accept === "video" ? "MP4 or WebM" : accept === "image" ? "JPEG, PNG, WebP or AVIF" : "an image (JPEG, PNG, WebP, AVIF) or a video (MP4, WebM)"}.`);
        continue;
      }
      next.push({ file, kind, title: titleFromFile(file.name), alt: "", progress: 0, error: null, done: false });
    }
    setItems((cur) => (multiple ? [...cur, ...next] : next.slice(0, 1)));
  }

  function update(i: number, patch: Partial<Pending>) {
    setItems((cur) => cur.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }

  async function start() {
    const missing = items.findIndex((x) => !x.done && x.kind === "image" && !x.alt.trim());
    if (missing >= 0) {
      update(missing, { error: "Describe the image for people who cannot see it." });
      document.getElementById(`${id}-alt-${missing}`)?.focus();
      return;
    }
    setBusy(true);
    const ids: string[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      if (it.done) continue;
      update(i, { error: null, progress: 0 });
      const r = await uploadFile(it.file, { title: it.title, alt: it.kind === "image" ? it.alt : null }, (p) => update(i, { progress: p }));
      if (r.ok) {
        update(i, { done: true, progress: 1 });
        ids.push(r.id);
      } else update(i, { error: r.message });
    }
    setBusy(false);
    if (ids.length) onUploaded(ids);
  }

  const pending = items.filter((x) => !x.done);
  return (
    <div className="flex flex-col gap-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
        className={cn("flex flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed px-6 py-10 text-center transition-colors duration-[200ms]", drag ? "border-burgundy-700 bg-pink-50" : "border-grey-300 bg-porcelain")}
      >
        <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-burgundy-700">
          <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
        </svg>
        <div>
          <p className="font-semibold">Drop {accept === "video" ? "videos" : accept === "image" ? "images" : "files"} here</p>
          <p className="mt-1 text-small text-grey-500">
            {accept !== "video" && "Images: JPEG, PNG, WebP or AVIF, up to 15 MB. "}
            {accept !== "image" && "Videos: MP4 or WebM, up to 200 MB."}
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={() => input.current?.click()}>
          Choose from this device
        </Button>
        <input ref={input} type="file" accept={acceptAttr} multiple={multiple} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => e.target.files && add(e.target.files)} />
      </div>
      {rejected && <Notice tone="danger" title="That file cannot be used">{rejected}</Notice>}

      {items.length > 0 && (
        <ul className="flex flex-col gap-4">
          {items.map((it, i) => (
            <li key={`${i}-${it.file.name}`} className="rounded-card border border-grey-200 p-4">
              <div className="flex items-center justify-between gap-3 text-small">
                <span className="min-w-0 truncate font-semibold">{it.file.name}</span>
                <span className="shrink-0 text-grey-500">
                  {it.kind === "image" ? "Image" : "Video"} · {formatBytes(it.file.size)}
                </span>
              </div>
              {it.done ? (
                <p className="mt-3 text-small font-semibold text-success-700">Uploaded</p>
              ) : (
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Field id={`${id}-title-${i}`} label="Title">
                    <Input id={`${id}-title-${i}`} value={it.title} maxLength={140} disabled={busy} onChange={(e) => update(i, { title: e.target.value })} />
                  </Field>
                  {it.kind === "image" ? (
                    <Field id={`${id}-alt-${i}`} label="Alt text" hint="What the image shows, for people using screen readers." error={it.error && !it.alt.trim() ? it.error : undefined}>
                      <Textarea id={`${id}-alt-${i}`} className="min-h-12" rows={2} maxLength={300} value={it.alt} disabled={busy} onChange={(e) => update(i, { alt: e.target.value, error: null })} aria-invalid={Boolean(it.error && !it.alt.trim())} />
                    </Field>
                  ) : (
                    <p className="self-end text-small text-grey-500">Add a poster image after upload if you want a custom cover.</p>
                  )}
                </div>
              )}
              {(busy || it.progress > 0) && !it.done && (
                <div className="mt-4">
                  <div className="h-1.5 overflow-hidden rounded-pill bg-grey-200" role="progressbar" aria-label={`Uploading ${it.file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(it.progress * 100)}>
                    <div className="h-full origin-left rounded-pill bg-burgundy-700 transition-transform duration-[200ms]" style={{ transform: `scaleX(${it.progress})` }} />
                  </div>
                </div>
              )}
              {it.error && (it.kind !== "image" || it.alt.trim()) && <p className="mt-3 text-small text-danger-700">{it.error}</p>}
            </li>
          ))}
        </ul>
      )}
      {pending.length > 0 && (
        <div className="flex justify-end gap-3">
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setItems([])}>
            Clear
          </Button>
          <Button type="button" loading={busy} loadingLabel="Uploading" onClick={start}>
            Upload {pending.length === 1 ? "file" : `${pending.length} files`}
          </Button>
        </div>
      )}
    </div>
  );
}
