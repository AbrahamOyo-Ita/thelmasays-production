"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { pageStatusAction, savePageAction, type PageState } from "@/app/admin/(app)/content/pages/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { BLOCK_LABEL, BLOCK_TYPES, emptyBlock, type Block, type BlockType } from "@/domain/cms/blocks";
import { slugify } from "@/lib/article-body";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/media-file";

function Result({ state }: { state: PageState }) {
  if (!state) return null;
  return <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>{state.message}</p>;
}

type Item = Record<string, string>;
type Draft = Block & Record<string, unknown>;
export type LibraryChoice = { id: string; kind: "image" | "video"; title: string; path: string | null; alt: string | null };

/** A repeating list of small records (cards, questions, quotes, figures). */
function ListEditor({ id, items, fields, max, onChange, addLabel }: {
  id: string; items: Item[]; fields: { key: string; label: string; long?: boolean; max: number }[]; max: number; onChange: (v: Item[]) => void; addLabel: string;
}) {
  const set = (i: number, k: string, v: string) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  return (
    <div className="flex flex-col gap-3">
      {items.map((it, i) => (
        <fieldset key={i} className="grid gap-3 rounded-card border border-grey-200 p-4 md:grid-cols-2">
          <legend className="px-1 text-micro font-semibold text-grey-500">{i + 1}</legend>
          {fields.map((f) => (
            <Field key={f.key} id={`${id}-${i}-${f.key}`} label={f.label} className={f.long ? "md:col-span-2" : undefined}>
              {f.long
                ? <Textarea id={`${id}-${i}-${f.key}`} value={it[f.key] ?? ""} maxLength={f.max} rows={3} onChange={(e) => set(i, f.key, e.target.value)} />
                : <Input id={`${id}-${i}-${f.key}`} value={it[f.key] ?? ""} maxLength={f.max} onChange={(e) => set(i, f.key, e.target.value)} />}
            </Field>
          ))}
          {items.length > 1 && (
            <div className="md:col-span-2">
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="min-h-11 text-small font-semibold text-danger-700 underline underline-offset-4">Remove {i + 1}</button>
            </div>
          )}
        </fieldset>
      ))}
      {items.length < max && (
        <div><Button type="button" variant="ghost" onClick={() => onChange([...items, Object.fromEntries(fields.map((f) => [f.key, ""]))])}>{addLabel}</Button></div>
      )}
    </div>
  );
}

function ImageField({ id, value, onChange, library }: { id: string; value: { path: string; alt: string }; onChange: (v: { path: string; alt: string }) => void; library: LibraryChoice[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set("file", file);
    const res = await fetch("/api/media/upload", { method: "POST", body }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { path?: string; error?: { message: string } } | null;
    setBusy(false);
    if (!res?.ok || !json?.path) return setError(json?.error?.message ?? "The image did not upload. Check your connection and try again.");
    onChange({ ...value, path: json.path });
  }
  return (
    <div className="flex flex-col gap-3">
      {library.some((m) => m.kind === "image" && m.path) && (
        <Field id={`${id}-library`} label="Choose from media library" optional>
          <Select id={`${id}-library`} value={library.find((m) => m.path === value.path)?.id ?? ""} onChange={(e) => {
            const m = library.find((x) => x.id === e.target.value);
            if (m?.path) onChange({ path: m.path, alt: m.alt ?? "" });
          }}>
            <option value="">Choose an image</option>
            {library.filter((m) => m.kind === "image" && m.path).map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </Select>
        </Field>
      )}
      {value.path && (
        // eslint-disable-next-line @next/next/no-img-element -- admin preview of a just-uploaded file
        <img src={mediaUrl(value.path)} alt="" className="aspect-[16/9] w-full max-w-md rounded-card object-cover" />
      )}
      <label className={cn("inline-flex min-h-11 w-fit cursor-pointer items-center rounded-input bg-grey-100 px-4 text-small font-semibold hover:bg-grey-200 focus-within:outline-2 focus-within:outline-burgundy-700", busy && "pointer-events-none opacity-60")}>
        {busy ? "Uploading..." : value.path ? "Replace image" : "Upload image"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {error && <p role="alert" className="text-small text-danger-700">{error}</p>}
      <Field id={`${id}-alt`} label="Describe the image" hint="For people using screen readers, and for search.">
        <Input id={`${id}-alt`} value={value.alt} maxLength={200} onChange={(e) => onChange({ ...value, alt: e.target.value })} />
      </Field>
    </div>
  );
}

function BlockFields({ id, b, set, library }: { id: string; b: Draft; set: (patch: Record<string, unknown>) => void; library: LibraryChoice[] }) {
  const input = (key: string, label: string, max: number, hint?: string) => (
    <Field id={`${id}-${key}`} label={label} hint={hint}>
      <Input id={`${id}-${key}`} value={String(b[key] ?? "")} maxLength={max} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );
  const area = (key: string, label: string, max: number, rows: number, hint?: string) => (
    <Field id={`${id}-${key}`} label={label} hint={hint} className="md:col-span-2">
      <Textarea id={`${id}-${key}`} value={String(b[key] ?? "")} maxLength={max} rows={rows} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );
  const link = "A site path like /contact, or a full https link.";
  switch (b.type) {
    case "hero":
      return <div className="grid gap-4 md:grid-cols-2">{input("eyebrow", "Small label", 60)}{input("title", "Headline", 120)}{area("intro", "Intro", 400, 3)}{input("ctaLabel", "Button text", 40, "Optional. Name the outcome.")}{input("ctaHref", "Button link", 300, link)}</div>;
    case "rich_text":
      return <div className="grid gap-4 md:grid-cols-2">{area("body", "Text", 20000, 10, "## for headings, **bold**, *italic*, - for lists, [text](/link) for links. A blank line between paragraphs.")}</div>;
    case "media":
      return <div className="flex flex-col gap-4"><ImageField id={id} value={b.image} onChange={(image) => set({ image })} library={library} />{input("caption", "Caption", 200)}</div>;
    case "video":
      return <div className="grid gap-4 md:grid-cols-2">
        <Field id={`${id}-video`} label="Video from media library" hint="Add a video to the library first.">
          <Select id={`${id}-video`} value={b.mediaId} onChange={(e) => set({ mediaId: e.target.value })}>
            <option value="">Choose a video</option>
            {library.filter((m) => m.kind === "video").map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </Select>
        </Field>
        {input("title", "Override title", 120, "Optional. Uses the library title by default.")}
      </div>;
    case "card_grid":
      return <div className="flex flex-col gap-4">{input("title", "Section title", 120)}<ListEditor id={`${id}-c`} items={b.cards} max={9} addLabel="Add a card" onChange={(cards) => set({ cards })}
        fields={[{ key: "title", label: "Card title", max: 80 }, { key: "href", label: "Link", max: 300 }, { key: "body", label: "Text", max: 300, long: true }]} /></div>;
    case "cta_band":
      return <div className="grid gap-4 md:grid-cols-2">{input("title", "Headline", 120)}{input("ctaLabel", "Button text", 40)}{area("body", "Text", 300, 2)}{input("ctaHref", "Button link", 300, link)}</div>;
    case "faq":
      return <div className="flex flex-col gap-4">{input("title", "Section title", 120)}<ListEditor id={`${id}-q`} items={b.items} max={20} addLabel="Add a question" onChange={(items) => set({ items })}
        fields={[{ key: "q", label: "Question", max: 200, long: true }, { key: "a", label: "Answer", max: 2000, long: true }]} /></div>;
    case "testimonials":
      return (
        <div className="flex flex-col gap-4">
          {input("title", "Section title", 120)}
          <ListEditor id={`${id}-t`} items={b.items} max={6} addLabel="Add a testimonial" onChange={(items) => set({ items })}
            fields={[{ key: "quote", label: "Their words", max: 500, long: true }, { key: "name", label: "Name", max: 80 }, { key: "role", label: "Role or company", max: 80 }]} />
          <label className="flex min-h-11 items-start gap-3 text-small">
            <input type="checkbox" checked={b.permission} onChange={(e) => set({ permission: e.target.checked })} className="mt-1 size-5 accent-burgundy-700" />
            <span>These are real words from real people, and I have their written permission to publish them with their name.</span>
          </label>
        </div>
      );
    case "stats":
      return <div className="flex flex-col gap-4">{input("title", "Section title", 120)}<ListEditor id={`${id}-s`} items={b.items} max={6} addLabel="Add a figure" onChange={(items) => set({ items })}
        fields={[{ key: "value", label: "Figure", max: 20 }, { key: "label", label: "What it counts", max: 80 }]} />{input("source", "Source", 200, "Where these figures come from, like Crystal Clean bookings, 2026. Shown under the figures.")}</div>;
    case "form_embed":
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <Field id={`${id}-form`} label="Form">
            <Select id={`${id}-form`} value={b.form} onChange={(e) => set({ form: e.target.value })}>
              <option value="newsletter">Newsletter sign-up</option>
              <option value="contact">Get in touch</option>
            </Select>
          </Field>
          {input("title", "Heading", 120, "Optional.")}
        </div>
      );
    case "event_list":
      return (
        <div className="grid gap-4 md:grid-cols-2">
          {input("title", "Section title", 120)}
          <Field id={`${id}-limit`} label="How many events">
            <Select id={`${id}-limit`} value={String(b.limit)} onChange={(e) => set({ limit: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
        </div>
      );
  }
}

export type EditorPage = { id: string; slug: string; title: string; seoTitle: string; seoDescription: string; blocks: Block[] };

/** WEB-001: build a page from typed blocks. Save keeps a draft; a publisher publishes from the status panel. */
export function PageEditor({ page, canEdit, library = [] }: { page: EditorPage; canEdit: boolean; library?: LibraryChoice[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<PageState, FormData>(savePageAction, null);
  const [title, setTitle] = useState(page.title);
  const [slug, setSlug] = useState(page.slug);
  const [slugTouched, setSlugTouched] = useState(Boolean(page.id));
  const [blocks, setBlocks] = useState<Draft[]>(page.blocks as Draft[]);
  const [adding, setAdding] = useState<BlockType>("hero");
  const f = state?.fields ?? {};

  useEffect(() => {
    if (state?.ok && state.id && state.preview) router.push(`/admin/content/pages/${state.id}/preview`);
    else if (state?.ok && state.id && !page.id) router.replace(`/admin/content/pages/${state.id}`);
  }, [state, page.id, router]);

  const move = (i: number, d: -1 | 1) => setBlocks((bs) => {
    const n = [...bs];
    const [x] = n.splice(i, 1);
    n.splice(i + d, 0, x!);
    return n;
  });

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="id" value={page.id} />
      <input type="hidden" name="blocks" value={JSON.stringify(blocks)} />
      <fieldset disabled={!canEdit} className="grid gap-4 md:grid-cols-2">
        <Field id="p-title" label="Title" error={f.title}>
          <Input id="p-title" name="title" value={title} maxLength={120} required onChange={(e) => { setTitle(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} />
        </Field>
        <Field id="p-slug" label="Web address" hint={`thelmasays.com/${slug || "..."}`} error={f.slug}>
          <Input id="p-slug" name="slug" value={slug} maxLength={60} required onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }} />
        </Field>
        <Field id="p-seo-title" label="Search title" optional hint="Defaults to the title." error={f.seoTitle}>
          <Input id="p-seo-title" name="seoTitle" defaultValue={page.seoTitle} maxLength={70} />
        </Field>
        <Field id="p-seo-desc" label="Search description" optional hint="Defaults to the hero intro." error={f.seoDescription}>
          <Input id="p-seo-desc" name="seoDescription" defaultValue={page.seoDescription} maxLength={159} />
        </Field>
      </fieldset>

      <ol className="flex flex-col gap-4" aria-label="Blocks">
        {blocks.map((b, i) => (
          <li key={i} className={cn("rounded-panel border bg-white p-5", f[`block.${i}`] ? "border-danger-700" : "border-grey-200")}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{i + 1}. {BLOCK_LABEL[b.type]}</h2>
              {canEdit && (
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move block ${i + 1} up`}>↑</Button>
                  <Button type="button" variant="ghost" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} aria-label={`Move block ${i + 1} down`}>↓</Button>
                  <Button type="button" variant="ghost" onClick={() => setBlocks((bs) => bs.filter((_, j) => j !== i))} aria-label={`Remove block ${i + 1}`}>Remove</Button>
                </div>
              )}
            </div>
            {f[`block.${i}`] && <p role="alert" className="mb-3 text-small text-danger-700">{f[`block.${i}`]}</p>}
            <fieldset disabled={!canEdit}>
              <BlockFields id={`b${i}`} b={b} library={library} set={(patch) => setBlocks((bs) => bs.map((x, j) => (j === i ? ({ ...x, ...patch } as Draft) : x)))} />
            </fieldset>
          </li>
        ))}
      </ol>
      {blocks.length === 0 && <p className="rounded-card bg-porcelain p-6 text-center text-small text-grey-700">No blocks yet. Start with a Hero.</p>}

      {canEdit && (
        <div className="flex flex-wrap items-end gap-3 rounded-card bg-porcelain p-4">
          <Field id="p-add" label="Add a block">
            <Select id="p-add" value={adding} onChange={(e) => setAdding(e.target.value as BlockType)}>
              {BLOCK_TYPES.map((t) => <option key={t} value={t}>{BLOCK_LABEL[t]}</option>)}
            </Select>
          </Field>
          <Button type="button" variant="secondary" disabled={blocks.length >= 40} onClick={() => setBlocks((bs) => [...bs, emptyBlock(adding) as Draft])}>Add block</Button>
        </div>
      )}

      {canEdit && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Save draft"}</Button>
            <Button type="submit" name="intent" value="preview" variant="secondary" size="lg" disabled={pending}>Save and preview</Button>
          </div>
          <Result state={state} />
        </div>
      )}
    </form>
  );
}

export function PageStatusButton({ id, to, label, variant = "primary" }: { id: string; to: "draft" | "published" | "archived"; label: string; variant?: "primary" | "secondary" | "destructive" }) {
  const [state, action, pending] = useActionState<PageState, FormData>(pageStatusAction, null);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <Button type="submit" variant={variant} disabled={pending}>{pending ? "Working…" : label}</Button>
      <Result state={state} />
    </form>
  );
}
