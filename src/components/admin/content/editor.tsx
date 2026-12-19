"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { saveArticleAction, type ContentState } from "@/app/admin/(app)/content/actions";
import { ArticleBody, ArticleCover } from "@/components/public/articles";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { TOPICS, TOPIC_LABEL, type Topic } from "@/domain/cms/topics";
import { clip, plainText, readingMinutes, slugify, wordCount } from "@/lib/article-body";
import { cn } from "@/lib/cn";

export type EditorValues = {
  id: string; title: string; slug: string; excerpt: string; body: string; topic: Topic; author: string;
  coverPath: string; coverUrl: string | null; coverAlt: string; seoTitle: string; seoDescription: string;
};

const err = (id: string, e?: string) => (e ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {});

function Counter({ value, max, warnAt }: { value: string; max: number; warnAt?: number }) {
  const n = value.length;
  return <span className={cn("tabular text-micro", n > max ? "text-danger-700" : warnAt && n > warnAt ? "text-warning-700" : "text-grey-500")}>{n} / {max}</span>;
}

/** Wrap or prefix the selection in the body textarea with Markdown, keeping the cursor sensible. */
function applyFormat(el: HTMLTextAreaElement, kind: "h2" | "h3" | "bold" | "italic" | "ul" | "ol" | "quote" | "link"): string {
  const { selectionStart: a, selectionEnd: b, value: v } = el;
  const sel = v.slice(a, b);
  const lineStart = v.lastIndexOf("\n", a - 1) + 1;
  const prefix = { h2: "## ", h3: "### ", ul: "- ", ol: "1. ", quote: "> " } as const;
  if (kind in prefix) {
    const p = prefix[kind as keyof typeof prefix];
    const block = v.slice(lineStart, b).split("\n").map((l, i) => (kind === "ol" ? `${i + 1}. ` : p) + l.replace(/^(#{2,3} |- |\d+\. |> )/, "")).join("\n");
    return v.slice(0, lineStart) + block + v.slice(b);
  }
  if (kind === "link") return `${v.slice(0, a)}[${sel || "link text"}](https://)${v.slice(b)}`;
  const mark = kind === "bold" ? "**" : "*";
  return `${v.slice(0, a)}${mark}${sel || (kind === "bold" ? "bold text" : "italic text")}${mark}${v.slice(b)}`;
}

const TOOLS: { kind: Parameters<typeof applyFormat>[1]; label: string; text: string }[] = [
  { kind: "h2", label: "Heading", text: "H2" },
  { kind: "h3", label: "Subheading", text: "H3" },
  { kind: "bold", label: "Bold", text: "B" },
  { kind: "italic", label: "Italic", text: "I" },
  { kind: "ul", label: "Bulleted list", text: "•" },
  { kind: "ol", label: "Numbered list", text: "1." },
  { kind: "quote", label: "Pull quote", text: "❝" },
  { kind: "link", label: "Link", text: "Link" },
];

export function ArticleEditor({ initial, canEdit, live }: { initial: EditorValues; canEdit: boolean; live: boolean }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ContentState, FormData>(saveArticleAction, null);
  const [v, setV] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial.id));
  const [view, setView] = useState<"write" | "preview">("write");
  const [width, setWidth] = useState<"mobile" | "desktop">("desktop");
  const [upload, setUpload] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const [dirty, setDirty] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const f = state?.fields ?? {};
  const id = (k: string) => `article-${k}`;

  const set = <K extends keyof EditorValues>(k: K, val: EditorValues[K]) => {
    setDirty(true);
    setV((prev) => ({ ...prev, [k]: val, ...(k === "title" && !slugTouched ? { slug: slugify(String(val)) } : {}) }));
  };

  useEffect(() => {
    if (!state?.ok) return;
    if (!initial.id && state.id) router.replace(`/admin/content/${state.id}`);
    else router.refresh();
    Promise.resolve().then(() => setDirty(false));
  }, [state, initial.id, router]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function onCover(file: File | undefined) {
    if (!file) return;
    setUpload({ busy: true, error: null });
    const body = new FormData();
    body.set("file", file);
    const res = await fetch("/api/media/upload", { method: "POST", body }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { path?: string; url?: string; error?: { message: string } } | null;
    if (!res?.ok || !json?.path) {
      setUpload({ busy: false, error: json?.error?.message ?? "The image did not upload. Check your connection and try again." });
      return;
    }
    setUpload({ busy: false, error: null });
    setDirty(true);
    setV((prev) => ({ ...prev, coverPath: json.path!, coverUrl: json.url! }));
  }

  const words = wordCount(v.body);
  const searchTitle = v.seoTitle || v.title || "Article title";
  const searchDesc = clip(v.seoDescription || v.excerpt || plainText(v.body) || "The summary shows here.");

  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]" noValidate>
      <input type="hidden" name="id" value={v.id} />
      <input type="hidden" name="coverPath" value={v.coverPath} />
      <input type="hidden" name="previousSlug" value={initial.slug} />
      {/* Hidden copies keep every field in the form while the preview tab is open. */}
      {view === "preview" && <input type="hidden" name="body" value={v.body} />}

      <div className="flex min-w-0 flex-col gap-5">
        <section className="rounded-panel bg-white p-5 shadow-panel md:p-6">
          <Field id={id("title")} label="Title" error={f.title}>
            <Input id={id("title")} name="title" value={v.title} onChange={(e) => set("title", e.target.value)} maxLength={140} disabled={!canEdit}
              placeholder="What the reader learns, in a few words" className="font-display text-[1.375rem]" {...err(id("title"), f.title)} />
          </Field>
          <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_12rem]">
            <Field id={id("slug")} label="Web address" hint={<>thelmasays.com/insights/<strong className="text-grey-950">{v.slug || "..."}</strong></>} error={f.slug}>
              <Input id={id("slug")} name="slug" value={v.slug} maxLength={90} disabled={!canEdit}
                onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-")); }} {...err(id("slug"), f.slug)} />
            </Field>
            <Field id={id("topic")} label="Topic">
              <Select id={id("topic")} name="topic" value={v.topic} onChange={(e) => set("topic", e.target.value as Topic)} disabled={!canEdit}>
                {TOPICS.map((t) => <option key={t} value={t}>{TOPIC_LABEL[t]}</option>)}
              </Select>
            </Field>
          </div>
          <Field id={id("excerpt")} label={<span className="flex w-full justify-between">Summary <Counter value={v.excerpt} max={300} warnAt={200} /></span>}
            hint="Shows under the title and on article cards. One or two sentences." error={f.excerpt} className="mt-4">
            <Textarea id={id("excerpt")} name="excerpt" rows={2} value={v.excerpt} maxLength={300} disabled={!canEdit} onChange={(e) => set("excerpt", e.target.value)} {...err(id("excerpt"), f.excerpt)} />
          </Field>
        </section>

        <section aria-labelledby="body-title" className="rounded-panel bg-white p-5 shadow-panel md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="body-title" className="font-sans text-base font-semibold">Article</h2>
            <div role="tablist" aria-label="Editor view" className="inline-flex rounded-pill bg-grey-100 p-1">
              {(["write", "preview"] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}
                  className={cn("min-h-9 rounded-pill px-4 text-small font-semibold transition-colors duration-200", view === k ? "bg-white text-grey-950 shadow-sm" : "text-grey-500 hover:text-grey-950")}>
                  {k === "write" ? "Write" : "Preview"}
                </button>
              ))}
            </div>
          </div>

          {view === "write" ? (
            <>
              <div role="toolbar" aria-label="Formatting" className="mt-4 flex flex-wrap gap-1 rounded-card bg-porcelain p-1">
                {TOOLS.map((t) => (
                  <button key={t.kind} type="button" aria-label={t.label} title={t.label} disabled={!canEdit}
                    onClick={() => { const el = bodyRef.current; if (el) { set("body", applyFormat(el, t.kind)); el.focus(); } }}
                    className={cn("min-h-11 min-w-11 rounded-input px-2 text-small font-semibold text-grey-700 hover:bg-white hover:text-burgundy-700 disabled:opacity-50", t.kind === "italic" && "italic", t.kind === "bold" && "font-extrabold")}>
                    {t.text}
                  </button>
                ))}
              </div>
              <label htmlFor={id("body")} className="sr-only">Article text</label>
              <Textarea ref={bodyRef} id={id("body")} name="body" value={v.body} onChange={(e) => set("body", e.target.value)} disabled={!canEdit}
                rows={22} maxLength={60000} className="mt-3 font-mono text-[0.9375rem] leading-[1.7]" aria-describedby={id("body-help")} {...(f.body ? err(id("body"), f.body) : {})}
                placeholder={"Start writing.\n\n## A heading\n\nA paragraph. **Bold**, *italic* and [a link](https://example.com).\n\n- A bullet point\n\n> A pull quote"} />
              {f.body && <p id={`${id("body")}-error`} className="mt-2 text-small text-danger-700">{f.body}</p>}
              <p id={id("body-help")} className="mt-2 flex flex-wrap justify-between gap-2 text-micro text-grey-500">
                <span>Leave a blank line between paragraphs. ## for headings, - for bullets, &gt; for a pull quote.</span>
                <span className="tabular">{words} words · {readingMinutes(words)} min read</span>
              </p>
            </>
          ) : (
            <div className="mt-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-micro text-grey-500">Exactly as readers see it. Check both widths before you publish.</p>
                <div role="group" aria-label="Preview width" className="inline-flex rounded-pill bg-grey-100 p-1">
                  {(["mobile", "desktop"] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={width === k} onClick={() => setWidth(k)}
                      className={cn("min-h-9 rounded-pill px-4 text-small font-semibold", width === k ? "bg-white text-grey-950 shadow-sm" : "text-grey-500")}>
                      {k === "mobile" ? "Phone" : "Desktop"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto rounded-card bg-grey-100 p-3 md:p-6">
                <div className={cn("mx-auto bg-white p-6 shadow-panel transition-[max-width] duration-200", width === "mobile" ? "max-w-[390px] rounded-[28px] p-5" : "max-w-[60rem] rounded-card md:p-10")}>
                  <p className="text-micro font-semibold tracking-[0.16em] text-grey-500 uppercase">{TOPIC_LABEL[v.topic]} · {readingMinutes(words)} min read</p>
                  <h1 className={cn("mt-3 font-display leading-[1.05] tracking-[-0.02em] text-grey-950", width === "mobile" ? "text-[2.125rem]" : "text-[3rem]")}>{v.title || "Untitled"}</h1>
                  {v.excerpt && <p className="mt-4 text-[1.1875rem] leading-relaxed text-grey-700">{v.excerpt}</p>}
                  <p className="mt-4 text-small"><span className="text-grey-500">By </span><span className="font-semibold">{v.author}</span></p>
                  <ArticleCover article={{ slug: v.slug || "preview", coverUrl: v.coverUrl, coverAlt: v.coverAlt }} sizes="60rem" className="mt-6 aspect-[16/9]" />
                  <ArticleBody body={v.body || "Nothing written yet."} className="mt-8 text-[1.0625rem]" />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <aside className="flex flex-col gap-5 xl:sticky xl:top-5 xl:self-start">
        <section aria-labelledby="cover-title" className="rounded-panel bg-white p-5 shadow-panel">
          <h2 id="cover-title" className="font-sans text-base font-semibold">Cover image</h2>
          <p className="mt-0.5 text-micro text-grey-500">Landscape, at least 1600 pixels wide. JPG, PNG or WebP up to 4 MB.</p>
          <ArticleCover article={{ slug: v.slug || "preview", coverUrl: v.coverUrl, coverAlt: v.coverAlt }} sizes="22rem" className="mt-4 aspect-[16/10]" />
          {canEdit && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className={cn("inline-flex min-h-11 cursor-pointer items-center rounded-input bg-grey-100 px-4 text-small font-semibold hover:bg-grey-200 focus-within:outline-2 focus-within:outline-burgundy-700", upload.busy && "pointer-events-none opacity-60")}>
                {upload.busy ? "Uploading..." : v.coverUrl ? "Replace image" : "Upload image"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void onCover(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {v.coverUrl && (
                <button type="button" onClick={() => { setDirty(true); setV((p) => ({ ...p, coverPath: "", coverUrl: null })); }}
                  className="min-h-11 px-3 text-small font-semibold text-danger-700 underline underline-offset-4">Remove</button>
              )}
            </div>
          )}
          {upload.error && <p role="alert" className="mt-2 text-small text-danger-700">{upload.error}</p>}
          <Field id={id("alt")} label="Describe the image" hint="For people using screen readers, and for search." error={f.coverAlt} className="mt-4">
            <Input id={id("alt")} name="coverAlt" value={v.coverAlt} maxLength={200} disabled={!canEdit} placeholder="Guests seated at round tables in a lit hall"
              onChange={(e) => set("coverAlt", e.target.value)} {...err(id("alt"), f.coverAlt)} />
          </Field>
        </section>

        <section aria-labelledby="seo-title" className="rounded-panel bg-white p-5 shadow-panel">
          <h2 id="seo-title" className="font-sans text-base font-semibold">Search and sharing</h2>
          <div className="mt-3 rounded-card bg-porcelain p-4">
            <p className="truncate text-micro text-grey-500">thelmasays.com › insights › {v.slug || "..."}</p>
            <p className="mt-1 line-clamp-2 text-[1.0625rem] leading-snug text-info-700">{searchTitle} | ThelmaSays</p>
            <p className="mt-1 line-clamp-3 text-small text-grey-700">{searchDesc}</p>
          </div>
          <Field id={id("seo-t")} label={<span className="flex w-full justify-between">Search title <Counter value={v.seoTitle} max={70} warnAt={60} /></span>} optional
            hint="Leave empty to use the article title." error={f.seoTitle} className="mt-4">
            <Input id={id("seo-t")} name="seoTitle" value={v.seoTitle} maxLength={70} disabled={!canEdit} onChange={(e) => set("seoTitle", e.target.value)} {...err(id("seo-t"), f.seoTitle)} />
          </Field>
          <Field id={id("seo-d")} label={<span className="flex w-full justify-between">Search description <Counter value={v.seoDescription} max={159} warnAt={150} /></span>} optional
            hint="Leave empty to use the summary." error={f.seoDescription} className="mt-4">
            <Textarea id={id("seo-d")} name="seoDescription" rows={3} value={v.seoDescription} maxLength={159} disabled={!canEdit} onChange={(e) => set("seoDescription", e.target.value)} {...err(id("seo-d"), f.seoDescription)} />
          </Field>
          <Field id={id("author")} label="Author" error={f.author} className="mt-4">
            <Input id={id("author")} name="author" value={v.author} maxLength={80} disabled={!canEdit} onChange={(e) => set("author", e.target.value)} {...err(id("author"), f.author)} />
          </Field>
        </section>

        {canEdit && (
          <div className="flex flex-col gap-3">
            {state && (
              <p role="status" className={cn("rounded-card p-3 text-small", state.ok ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700")}>{state.message}</p>
            )}
            <Button type="submit" size="lg" loading={pending} loadingLabel="Saving" disabled={upload.busy}>
              {initial.id ? "Save changes" : "Create draft"}
            </Button>
            {!live && <p className="text-micro text-grey-500">Preview mode: saving needs the database. Upload and preview work now.</p>}
            {dirty && live && <p className="text-micro text-warning-700">You have unsaved changes.</p>}
          </div>
        )}
      </aside>
    </form>
  );
}
