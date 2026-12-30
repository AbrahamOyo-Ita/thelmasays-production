"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { CHAT_FILE_MAX_BYTES, formatDuration, VOICE_MAX_SECONDS } from "@/lib/chat-file";

export type Outgoing = { kind: "text" | "image" | "document" | "voice"; body: string; file?: Blob; fileName?: string; duration?: number };

const DOC_ACCEPT = ".pdf,.docx,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** Photos are resized on the phone to 1600 px JPEG: quicker on mobile data, and well inside the size limit. */
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
}

const iconBtn = "grid size-11 shrink-0 place-items-center rounded-full text-grey-700 transition-colors duration-[200ms] hover:bg-grey-100 hover:text-burgundy-700 disabled:opacity-40";

export function ChatComposer({ onSend, onActivity, placeholder = "Message" }: { onSend: (o: Outgoing) => Promise<string | null>; onActivity?: () => void; placeholder?: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const canRecord = useSyncExternalStore(noop, () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia, () => false);
  const area = useRef<HTMLTextAreaElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const doc = useRef<HTMLInputElement>(null);
  const rec = useRef<{ recorder: MediaRecorder; stream: MediaStream; chunks: Blob[]; started: number; timer: ReturnType<typeof setInterval>; keep: boolean } | null>(null);

  useEffect(() => () => {
    const r = rec.current;
    if (!r) return;
    r.keep = false;
    clearInterval(r.timer);
    if (r.recorder.state !== "inactive") r.recorder.stop();
    r.stream.getTracks().forEach((t) => t.stop());
  }, []);

  const fit = () => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const report = async (p: Promise<string | null>) => {
    const msg = await p;
    if (msg) setError(msg);
  };

  const sendText = () => {
    const body = text.trim();
    if (!body) return;
    setText("");
    setError("");
    requestAnimationFrame(fit);
    void report(onSend({ kind: "text", body }));
    area.current?.focus();
  };

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    const blob = await shrinkPhoto(file);
    if (blob.size > CHAT_FILE_MAX_BYTES) return setError("That photo is over 5 MB. Choose a smaller one.");
    const body = text.trim();
    setText("");
    void report(onSend({ kind: "image", body, file: blob, fileName: "photo.jpg" }));
  };

  const onDoc = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (file.size > CHAT_FILE_MAX_BYTES) return setError("That file is over 5 MB. Send a smaller copy.");
    const body = text.trim();
    setText("");
    void report(onSend({ kind: "document", body, file, fileName: file.name }));
  };

  const startRecording = async () => {
    setError("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setError("Allow the microphone in your browser settings to send a voice note.");
      return;
    }
    const mimeType = pickMime();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 32_000 } : undefined);
    const state = { recorder, stream, chunks: [] as Blob[], started: Date.now(), keep: true, timer: setInterval(() => {
      const s = (Date.now() - state.started) / 1000;
      setSeconds(s);
      if (s >= VOICE_MAX_SECONDS) stopRecording(true);
    }, 250) };
    rec.current = state;
    recorder.ondataavailable = (ev) => ev.data.size && state.chunks.push(ev.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      clearInterval(state.timer);
      const duration = Math.max(1, Math.round((Date.now() - state.started) / 1000));
      if (!state.keep || duration < 1) return;
      const blob = new Blob(state.chunks, { type: (recorder.mimeType || mimeType || "audio/webm").split(";")[0] });
      void report(onSend({ kind: "voice", body: "", file: blob, fileName: "voice-note", duration }));
    };
    recorder.start(1000);
    setSeconds(0);
    setRecording(true);
  };

  function stopRecording(keep: boolean) {
    const r = rec.current;
    if (!r) return;
    r.keep = keep;
    if (r.recorder.state !== "inactive") r.recorder.stop();
    rec.current = null;
    setRecording(false);
  }

  return (
    <div className="border-t border-grey-200 bg-white px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4">
      {error && <p role="alert" className="mx-auto mb-2 max-w-3xl rounded-card bg-danger-50 px-3 py-2 text-small text-danger-700">{error}</p>}
      <div className="mx-auto flex max-w-3xl items-end gap-1">
        {recording ? (
          <>
            <button type="button" onClick={() => stopRecording(false)} className={iconBtn} aria-label="Delete voice note">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" /></svg>
            </button>
            <div className="flex min-h-11 flex-1 items-center gap-3 rounded-pill bg-grey-100 px-4" role="status" aria-live="polite">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-danger-700 motion-safe:animate-pulse" />
              <span className="text-ui font-semibold tabular-nums">{formatDuration(seconds)}</span>
              <span className="text-small text-grey-500">Recording</span>
            </div>
            <button type="button" onClick={() => stopRecording(true)} aria-label="Send voice note"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-burgundy-700 text-white hover:bg-burgundy-900">
              <SendIcon />
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => doc.current?.click()} className={iconBtn} aria-label="Send a document">
              <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m20.5 11.5-8.1 8.1a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></svg>
            </button>
            <button type="button" onClick={() => photo.current?.click()} className={iconBtn} aria-label="Send a photo">
              <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-8.5 8.5" /></svg>
            </button>
            <label htmlFor="chat-text" className="sr-only">Message</label>
            <textarea id="chat-text" ref={area} rows={1} value={text} placeholder={placeholder} maxLength={4000}
              onChange={(e) => { setText(e.target.value); fit(); onActivity?.(); }}
              onFocus={onActivity}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) {
                  e.preventDefault();
                  sendText();
                }
              }}
              className="max-h-40 min-h-11 flex-1 resize-none rounded-[1.375rem] bg-grey-100 px-4 py-2.5 text-ui leading-6 text-grey-950 placeholder:text-grey-500 focus:bg-white focus:shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] focus:outline-none" />
            {text.trim() || !canRecord ? (
              <button type="button" onClick={sendText} disabled={!text.trim()} aria-label="Send message"
                className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-burgundy-700 text-white transition-[background-color,opacity] duration-[200ms] hover:bg-burgundy-900 disabled:opacity-40")}>
                <SendIcon />
              </button>
            ) : (
              <button type="button" onClick={startRecording} aria-label="Record a voice note"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-burgundy-700 text-white hover:bg-burgundy-900">
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
              </button>
            )}
          </>
        )}
      </div>
      <input ref={photo} type="file" accept="image/jpeg,image/png,image/webp,image/*" className="hidden" onChange={onPhoto} tabIndex={-1} />
      <input ref={doc} type="file" accept={DOC_ACCEPT} className="hidden" onChange={onDoc} tabIndex={-1} />
    </div>
  );
}

const noop = () => () => {};

function SendIcon() {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6l-.1 6.5L15 12 3.3 13.9z" /></svg>;
}
