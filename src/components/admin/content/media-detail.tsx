"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/labels";
import { VideoPlayer } from "@/components/public/cms/video-player";
import type { MediaInfo, MediaItem } from "@/domain/cms/media-types";
import type { Placement } from "@/domain/cms/usage";
import { providerLabel } from "@/domain/cms/video-url";
import { setMediaArchivedAction, updateMediaAction } from "@/app/admin/content/actions";
import { formatBytes } from "./upload";
import { when } from "./status";
import { Counter, Dialog, MediaThumb, Notice, ProviderBadge } from "./ui";
import { MediaPicker } from "./media-picker";

/** WEB-010 / WEB-015: one item, where it appears, and its details. */
export function MediaDetail({ item, placements, poster }: { item: MediaItem; placements: Placement[]; poster: MediaInfo | null }) {
  const router = useRouter();
  const [form, setForm] = useState({ title: item.title, alt: item.altText ?? "", caption: item.caption ?? "", credit: item.credit ?? "", orientation: item.orientation as string, posterId: item.posterId });
  const [posterInfo, setPosterInfo] = useState<MediaInfo | null>(poster);
  const [pickPoster, setPickPoster] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "archive">(null);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [copied, setCopied] = useState(false);
  const dirty = form.title !== item.title || form.alt !== (item.altText ?? "") || form.caption !== (item.caption ?? "") || form.credit !== (item.credit ?? "") || form.orientation !== item.orientation || form.posterId !== item.posterId;
  const archived = item.status === "archived";
  const live = placements.filter((p) => p.live);
  const draftOnly = placements.filter((p) => !p.live && p.draft);
  const isImage = item.kind === "image";
  const src = item.preview.src;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return setMessage({ tone: "danger", text: "Give it a title so you can find it later." });
    if (isImage && !form.alt.trim()) return setMessage({ tone: "danger", text: "Describe the image for people who cannot see it." });
    setBusy("save");
    const r = await updateMediaAction(item.id, form);
    setBusy(null);
    if (!r.ok) return setMessage({ tone: "danger", text: r.error.message });
    setMessage({ tone: "success", text: live.length ? "Saved. Live pages show the change now." : "Saved." });
    router.refresh();
  }

  async function setArchived(next: boolean) {
    setBusy("archive");
    const r = await setMediaArchivedAction(item.id, next);
    setBusy(null);
    setConfirmArchive(false);
    if (!r.ok) return setMessage({ tone: "danger", text: r.error.code === "MEDIA_IN_USE" ? "It is still on a live page. Replace it there and publish, then archive it." : r.error.message });
    setMessage({ tone: "success", text: next ? "Archived. It no longer appears in the picker." : "Restored to the library." });
    router.refresh();
  }

  const placementList = (list: Placement[]) => (
    <ul className="surface divide-y divide-grey-100 overflow-hidden">
      {list.map((p, i) => (
        <li key={`${p.entryKey}-${p.blockId}-${p.field}-${i}`}>
          <Link
            href={`/admin/content/pages/${p.entryKey}${p.blockId ? `?section=${encodeURIComponent(p.blockId)}` : p.entryKey === "site" ? "?section=settings" : "?section=seo"}`}
            className="group flex min-h-14 items-center gap-3 px-4 py-3 transition-colors duration-[200ms] hover:bg-porcelain"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-small font-semibold group-hover:text-burgundy-700">
                {p.entryTitle} <span aria-hidden="true">›</span> {p.section}
              </span>
              <span className="block text-micro text-grey-500">{p.field}</span>
            </span>
            {p.live && p.draft ? (
              <StatusBadge status="success">Live</StatusBadge>
            ) : p.live ? (
              <StatusBadge status="warning">Live, removed in draft</StatusBadge>
            ) : (
              <StatusBadge status="info">Draft only</StatusBadge>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mt-2">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ProviderBadge kind={item.kind} source={item.source} />
            {archived && <StatusBadge status="neutral">Archived</StatusBadge>}
          </div>
          <h1 className="mt-2 font-display text-[1.75rem] leading-tight tracking-[-0.02em] break-words">{item.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {item.externalUrl && (
            <a href={item.externalUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center rounded-input px-4 text-small font-semibold text-burgundy-700 hover:bg-pink-50">
              Open on {providerLabel(item.source as "youtube" | "tiktok" | "facebook")}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {archived ? (
            <Button variant="secondary" loading={busy === "archive"} onClick={() => setArchived(false)}>
              Restore to library
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => setConfirmArchive(true)} disabled={live.length > 0} title={live.length ? "Remove it from live pages first" : undefined}>
              Archive
            </Button>
          )}
        </div>
      </header>

      {message && (
        <div className="mt-4">
          <Notice tone={message.tone} title={message.text} />
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-8">
          {/* Preview */}
          <div className="overflow-hidden rounded-card bg-grey-100">
            {item.preview.kind === "image" ? (
              <div className="relative mx-auto" style={{ aspectRatio: item.width && item.height ? `${item.width} / ${item.height}` : "4 / 3", maxHeight: "34rem" }}>
                <Image src={item.preview.src} alt={item.altText ?? ""} fill sizes="(min-width: 1024px) 640px, 100vw" className="object-contain" />
              </div>
            ) : (
              <div className={item.orientation === "portrait" ? "mx-auto max-w-[22rem]" : ""}>
                <VideoPlayer video={item.preview} title={item.title} />
              </div>
            )}
          </div>

          {/* Where it's used */}
          <section aria-labelledby="usage-title">
            <h2 id="usage-title" className="font-display text-[1.375rem] leading-tight">
              Where it is used
            </h2>
            {placements.length === 0 ? (
              <p className="mt-3 rounded-card bg-porcelain px-4 py-5 text-small text-grey-700">Not on any page yet. Open a page in Content, choose a section, then pick this from the library.</p>
            ) : (
              <div className="mt-3 flex flex-col gap-5">
                {live.length > 0 && (
                  <div>
                    <p className="mb-2 text-small text-grey-700">Visitors see it in {live.length === 1 ? "1 place" : `${live.length} places`}:</p>
                    {placementList(live)}
                  </div>
                )}
                {draftOnly.length > 0 && (
                  <div>
                    <p className="mb-2 text-small text-grey-700">In drafts, not live yet:</p>
                    {placementList(draftOnly)}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Details */}
        <div className="flex flex-col gap-6">
          <form onSubmit={save} className="surface flex flex-col gap-5 p-5 md:p-6" noValidate>
            <h2 className="font-display text-[1.375rem] leading-tight">Details</h2>
            <Field id="m-title" label={<span className="flex w-full justify-between gap-3"><span>Title</span><Counter value={form.title.length} max={140} /></span>} hint="Only you see this. It helps you find the item later.">
              <Input id="m-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            {isImage && (
              <Field id="m-alt" label={<span className="flex w-full justify-between gap-3"><span>Alt text</span><Counter value={form.alt.length} max={300} /></span>} hint="What the image shows, for people using screen readers and for search.">
                <Textarea id="m-alt" rows={3} value={form.alt} onChange={(e) => setForm({ ...form, alt: e.target.value })} />
              </Field>
            )}
            <Field id="m-caption" label="Caption" optional hint="Shown under the item where a section has room for it.">
              <Input id="m-caption" value={form.caption} maxLength={200} onChange={(e) => setForm({ ...form, caption: e.target.value })} />
            </Field>
            <Field id="m-credit" label="Credit" optional hint="Photographer or source, if they should be named.">
              <Input id="m-credit" value={form.credit} maxLength={120} onChange={(e) => setForm({ ...form, credit: e.target.value })} />
            </Field>
            {!isImage && (
              <>
                <Field id="m-shape" label="Shape" hint="Vertical for TikTok, Reels and Shorts. The player frame follows this.">
                  <Select
                    id="m-shape"
                    aria-describedby="m-shape-hint"
                    value={form.orientation}
                    onChange={(v) => setForm({ ...form, orientation: v })}
                    options={[
                      { value: "landscape", label: "Wide (16:9)", description: "YouTube, Facebook and most uploads" },
                      { value: "portrait", label: "Vertical (9:16)", description: "TikTok, Reels and Shorts" },
                      { value: "square", label: "Square (1:1)" },
                    ]}
                  />
                </Field>
                <div>
                  <p className="text-small font-semibold">Cover image</p>
                  <p className="mt-1 text-small text-grey-500">{item.source === "youtube" ? "Optional. YouTube's own thumbnail shows if you leave this empty." : "Shown before the video plays. Without one, a burgundy cover shows."}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <MediaThumb media={posterInfo?.preview ?? null} className="aspect-video w-28 shrink-0 rounded-input" sizes="112px" />
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="secondary" onClick={() => setPickPoster(true)}>
                        {form.posterId ? "Change" : "Choose image"}
                      </Button>
                      {form.posterId && (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            setForm({ ...form, posterId: null });
                            setPosterInfo(null);
                          }}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
            <div className="flex justify-end">
              <Button type="submit" loading={busy === "save"} loadingLabel="Saving" disabled={!dirty}>
                Save details
              </Button>
            </div>
          </form>

          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 rounded-card bg-porcelain p-5 text-small">
            <dt className="text-grey-500">Type</dt>
            <dd>{isImage ? "Image" : item.source === "upload" ? "Uploaded video" : `${providerLabel(item.source as "youtube" | "tiktok" | "facebook")} video`}</dd>
            {item.width && item.height && (
              <>
                <dt className="text-grey-500">Size</dt>
                <dd className="tabular">
                  {item.width} × {item.height} px{item.bytes ? ` · ${formatBytes(item.bytes)}` : ""}
                </dd>
              </>
            )}
            {!item.width && item.bytes ? (
              <>
                <dt className="text-grey-500">File size</dt>
                <dd className="tabular">{formatBytes(item.bytes)}</dd>
              </>
            ) : null}
            <dt className="text-grey-500">Added</dt>
            <dd>{when(item.createdAt)}</dd>
            {(src || item.externalUrl) && (
              <>
                <dt className="text-grey-500">Link</dt>
                <dd className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{item.externalUrl ?? src}</span>
                  <button
                    type="button"
                    className="shrink-0 font-semibold text-burgundy-700 underline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(item.externalUrl ?? new URL(src!, window.location.origin).toString());
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    }}
                  >
                    {copied ? "Copied" : "Copy"}
                  </button>
                </dd>
              </>
            )}
          </dl>
        </div>
      </div>

      <MediaPicker
        open={pickPoster}
        onClose={() => setPickPoster(false)}
        accept="image"
        onPick={(m) => {
          setForm((f) => ({ ...f, posterId: m.id }));
          setPosterInfo({ title: m.title, kind: m.kind, source: m.source, preview: m.preview });
        }}
      />
      <Dialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title="Archive this item?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmArchive(false)}>
              Keep it
            </Button>
            <Button variant="destructive" loading={busy === "archive"} onClick={() => setArchived(true)}>
              Archive
            </Button>
          </>
        }
      >
        <p className="text-grey-700">It leaves the picker. {draftOnly.length ? "Drafts that use it will show their colour artwork instead until you pick something else. " : ""}You can restore it from Archived at any time.</p>
      </Dialog>
    </div>
  );
}
