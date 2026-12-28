"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addVideoAction, finishUploadAction, startUploadAction } from "@/app/admin/(app)/content/media/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { checkMediaUpload } from "@/domain/cms/media-upload-check";

function sendFile(url: string, file: File, onProgress: (n: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? "That file is too large." : "The upload was refused. Try again."));
    xhr.onerror = () => reject(new Error("The connection dropped. Try again on a stronger connection."));
    xhr.send(file);
  });
}

export function MediaManager() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function addLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const r = await addVideoAction({ url, title: videoTitle });
    setBusy(false);
    if (!r.ok) return setMessage({ ok: false, text: r.message });
    router.push(`/admin/content/media/${r.data.id}`);
  }

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) return;
    const kind = file.type.startsWith("image/") ? "image" : "video";
    const problem = checkMediaUpload({ kind, mime: file.type, bytes: file.size });
    if (problem) return setMessage({ ok: false, text: problem });
    if (kind === "image" && !alt.trim()) return setMessage({ ok: false, text: "Describe the image for people who cannot see it." });
    setBusy(true);
    setProgress(0);
    setMessage(null);
    const start = await startUploadAction({ kind, title: title.trim() || file.name.replace(/\.[^.]+$/, ""), mime: file.type, bytes: file.size });
    if (!start.ok) { setBusy(false); return setMessage({ ok: false, text: start.message }); }
    try {
      await sendFile(start.data.url, file, setProgress);
      const finish = await finishUploadAction(start.data.id, alt);
      if (!finish.ok) throw new Error(finish.message);
      router.push(`/admin/content/media/${start.data.id}`);
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "The upload failed. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={(e) => { void addLink(e); }} className="rounded-panel border border-grey-200 bg-white p-5">
        <h2 className="font-display text-h3">Add a video link</h2>
        <p className="mt-1 text-small text-grey-500">YouTube, TikTok or Facebook. The player loads when someone presses play.</p>
        <div className="mt-4 grid gap-4">
          <Field id="video-url" label="Video link"><Input id="video-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://..." /></Field>
          <Field id="video-title" label="Title" optional><Input id="video-title" value={videoTitle} onChange={(e) => setVideoTitle(e.target.value)} maxLength={140} /></Field>
          <div><Button type="submit" disabled={busy}>Add video</Button></div>
        </div>
      </form>
      <form onSubmit={(e) => { void upload(e); }} className="rounded-panel border border-grey-200 bg-white p-5">
        <h2 className="font-display text-h3">Upload a file</h2>
        <p className="mt-1 text-small text-grey-500">Images up to 15 MB, MP4 or WebM video up to 200 MB.</p>
        <div className="mt-4 grid gap-4">
          <Field id="media-file" label="Image or video">
            <Input id="media-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm" required onChange={(e) => {
              const next = e.target.files?.[0] ?? null;
              setFile(next);
              setTitle(next?.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") ?? "");
            }} />
          </Field>
          <Field id="media-title" label="Title"><Input id="media-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required /></Field>
          {file?.type.startsWith("image/") && <Field id="media-alt" label="Describe the image"><Input id="media-alt" value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={300} required /></Field>}
          {busy && <p role="status" className="text-small text-grey-700">Uploading: {progress}%</p>}
          <div><Button type="submit" disabled={busy || !file}>Upload file</Button></div>
        </div>
      </form>
      {message && <p role={message.ok ? "status" : "alert"} className={`text-small ${message.ok ? "text-success-700" : "text-danger-700"}`}>{message.text}</p>}
    </div>
  );
}
