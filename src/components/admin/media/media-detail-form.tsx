"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { archiveMediaAction, featureVideoAction, updateMediaAction } from "@/app/admin/(app)/content/media/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import type { MediaItem } from "@/domain/cms/media-library";

export function MediaDetailForm({ media, posters, canFeature, featured }: { media: MediaItem; posters: { id: string; title: string }[]; canFeature: boolean; featured: boolean }) {
  const router = useRouter();
  const [title, setTitle] = useState(media.title);
  const [alt, setAlt] = useState(media.alt ?? "");
  const [caption, setCaption] = useState(media.caption ?? "");
  const [credit, setCredit] = useState(media.credit ?? "");
  const [posterId, setPosterId] = useState(media.posterId ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const r = await updateMediaAction(media.id, { title, alt, caption, credit, posterId: posterId || null });
    setBusy(false);
    setMessage({ ok: r.ok, text: r.ok ? "Media details saved." : r.message });
    if (r.ok) router.refresh();
  }
  async function archive() {
    setBusy(true);
    const r = await archiveMediaAction(media.id, media.status !== "archived");
    setBusy(false);
    setMessage({ ok: r.ok, text: r.ok ? media.status === "archived" ? "Media restored." : "Media archived." : r.message });
    if (r.ok) router.refresh();
  }
  async function feature() {
    setBusy(true);
    const r = await featureVideoAction(media.id, !featured);
    setBusy(false);
    setMessage({ ok: r.ok, text: r.ok ? featured ? "Removed from Featured work." : "Added to Featured work." : r.message });
    if (r.ok) router.refresh();
  }
  return (
    <form onSubmit={(e) => { void save(e); }} className="grid gap-4">
      <Field id="detail-title" label="Title"><Input id="detail-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required /></Field>
      {media.kind === "image" && <Field id="detail-alt" label="Describe the image"><Textarea id="detail-alt" value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={300} rows={2} required /></Field>}
      <Field id="detail-caption" label="Caption" optional><Textarea id="detail-caption" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} rows={2} /></Field>
      <Field id="detail-credit" label="Credit" optional><Input id="detail-credit" value={credit} onChange={(e) => setCredit(e.target.value)} maxLength={120} /></Field>
      {media.kind === "video" && <Field id="detail-poster" label="Poster image" optional>
        <select id="detail-poster" value={posterId} onChange={(e) => setPosterId(e.target.value)} className="min-h-11 w-full rounded-input border border-grey-300 bg-white px-3">
          <option value="">Use provider thumbnail or no poster</option>
          {posters.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
      </Field>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>Save details</Button>
        <Button type="button" variant="secondary" disabled={busy || media.status === "pending"} onClick={() => { void archive(); }}>{media.status === "archived" ? "Restore" : "Archive"}</Button>
        {canFeature && media.kind === "video" && media.status === "ready" && <Button type="button" variant="secondary" disabled={busy} onClick={() => { void feature(); }}>{featured ? "Remove from Featured work" : "Feature on home"}</Button>}
      </div>
      {message && <p role={message.ok ? "status" : "alert"} className={`text-small ${message.ok ? "text-success-700" : "text-danger-700"}`}>{message.text}</p>}
    </form>
  );
}
