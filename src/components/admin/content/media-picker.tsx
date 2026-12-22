"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { cn } from "@/lib/cn";
import { SearchInput } from "@/components/ui/controls";
import type { MediaAccept } from "@/domain/cms/fields";
import type { MediaItem } from "@/domain/cms/media-types";
import { getMediaItemAction, listMediaAction } from "@/app/admin/content/actions";
import { Dialog, MediaThumb, Notice, ProviderBadge } from "./ui";
import { UploadForm, VideoLinkForm } from "./add-media";

type Tab = "library" | "upload" | "link";

/** Choose from the library, upload a file, or paste a video link, without leaving the page editor. */
export function MediaPicker({ open, onClose, accept, onPick }: { open: boolean; onClose: () => void; accept: MediaAccept; onPick: (item: MediaItem) => void }) {
  const id = useId();
  const [tab, setTab] = useState<Tab>("library");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadsEnabled, setUploadsEnabled] = useState(true);
  const [, startTransition] = useTransition();
  const tabs: { key: Tab; label: string }[] = [
    { key: "library", label: "Library" },
    { key: "upload", label: accept === "video" ? "Upload a video" : accept === "image" ? "Upload an image" : "Upload" },
    ...(accept !== "image" ? [{ key: "link" as Tab, label: "Paste a video link" }] : []),
  ];

  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = window.setTimeout(() => {
      startTransition(async () => {
        const r = await listMediaAction({ kind: accept === "any" ? undefined : accept, q: q || undefined });
        if (!live) return;
        if (r.ok) {
          setItems(r.data.items);
          setUploadsEnabled(r.data.uploadsEnabled);
          setError(null);
        } else setError(r.error.message);
      });
    }, q ? 250 : 0);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [open, q, accept]);

  async function pickById(mediaId: string) {
    const r = await getMediaItemAction(mediaId);
    if (r.ok) {
      onPick(r.data);
      onClose();
    } else setError(r.error.message);
  }

  const noun = accept === "image" ? "image" : accept === "video" ? "video" : "image or video";
  return (
    <Dialog open={open} onClose={onClose} title={`Choose ${noun === "image or video" ? "an image or video" : `a${noun === "image" ? "n" : ""} ${noun}`}`} size="xl">
      <div role="tablist" aria-label="Where from" className="mb-5 flex gap-1 overflow-x-auto rounded-input bg-grey-100 p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            id={`${id}-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`${id}-panel`}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn("min-h-10 shrink-0 rounded-[calc(var(--radius-input)-2px)] px-4 text-small font-semibold transition-colors duration-[200ms]", tab === t.key ? "bg-white text-grey-950 shadow-sm" : "text-grey-700 hover:text-grey-950")}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`}>
        {error && (
          <div className="mb-4">
            <Notice tone="danger" title="Something went wrong">
              {error}
            </Notice>
          </div>
        )}
        {tab === "library" && (
          <>
            <SearchInput id={`${id}-q`} label="Search the library" placeholder="Search by title or description" value={q} onChange={setQ} />
            {items === null ? (
              <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-busy="true" aria-label="Loading">
                {Array.from({ length: 10 }, (_, i) => (
                  <li key={i} className="aspect-[4/3] animate-pulse rounded-card bg-grey-100" />
                ))}
              </ul>
            ) : items.length === 0 ? (
              <div className="mt-8 rounded-card bg-porcelain px-6 py-10 text-center">
                <p className="font-semibold">{q ? `Nothing matches "${q}".` : `No ${noun}s in the library yet.`}</p>
                <p className="mt-1 text-small text-grey-500">{accept === "image" ? "Upload one to use it here." : "Upload one, or paste a YouTube, TikTok or Facebook link."}</p>
              </div>
            ) : (
              <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {items.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(m);
                        onClose();
                      }}
                      className="group block w-full rounded-card text-left focus-visible:outline-2"
                    >
                      <MediaThumb media={m.preview} className="aspect-[4/3] rounded-card ring-burgundy-700 transition-shadow duration-[200ms] group-hover:ring-2" />
                      <span className="mt-2 flex items-center gap-2">
                        <ProviderBadge kind={m.kind} source={m.source} />
                      </span>
                      <span className="mt-1 line-clamp-2 block text-small font-semibold">{m.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {tab === "upload" &&
          (uploadsEnabled ? (
            <UploadForm accept={accept} multiple={false} onUploaded={(ids) => ids[0] && pickById(ids[0])} />
          ) : (
            <Notice tone="warning" title="File uploads are not set up yet">
              {accept === "image" ? "Ask your developer to connect Supabase Storage." : "Paste a YouTube, TikTok or Facebook link instead, or ask your developer to connect Supabase Storage."}
            </Notice>
          ))}
        {tab === "link" && <VideoLinkForm autoFocus onAdded={pickById} />}
      </div>
    </Dialog>
  );
}
