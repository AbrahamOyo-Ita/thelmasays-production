"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { blocks, type AnyBlock, type BlockType } from "@/domain/cms/blocks";
import { newBlockId, pageTemplates, seoSchema, seoSpecs, settingsSchema, settingsSpecs, validatePage, type PageDocument, type Seo, type SiteSettings } from "@/domain/cms/pages";
import { plainText } from "@/domain/cms/text";
import type { EntrySummary, EntryStatus } from "@/domain/cms/service";
import type { MediaItem } from "@/domain/cms/media-types";
import { saveAndTransitionAction, saveDraftAction, transitionAction, type ActionError } from "@/app/admin/content/actions";
import { Down, Fields, Trash, Up, move, newItem, type EditorContext, type MediaIndex } from "./field-editor";
import { Dialog, Notice } from "./ui";
import { EntryStatus as StatusBadge, when } from "./status";
import { DateTimePicker } from "@/components/ui/date-picker";

type Props = {
  entry: EntrySummary;
  canPublish: boolean;
  initialSection?: string;
  media: MediaIndex;
} & ({ kind: "page"; pageKey: keyof typeof pageTemplates; document: PageDocument; seo: Seo } | { kind: "settings"; pageKey: "site"; document: SiteSettings; seo: Seo });

type Flash = { tone: "success" | "danger" | "warning" | "info"; title: string; body?: string; conflict?: boolean } | null;

const TITLE_TYPES: BlockType[] = ["hero", "page_hero", "coming_soon"];

function blockTitle(b: AnyBlock): string {
  if (b.type === "hero") return plainText(b.lines.join(" ")) || blocks.hero.label;
  const r = b as Record<string, unknown>;
  for (const k of ["title", "heading", "label", "eyebrow"]) {
    const v = r[k];
    if (typeof v === "string" && v.trim()) return plainText(v);
  }
  return blocks[b.type].label;
}

function issuesToErrors(issues: { path: (string | number)[]; message: string }[], prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = [prefix, ...i.path.map(String)].filter(Boolean).join(".");
    out[k] ??= i.message;
  }
  return out;
}

export function PageEditor(props: Props) {
  const router = useRouter();
  const isPage = props.kind === "page";
  const [doc, setDoc] = useState<PageDocument | SiteSettings>(props.document);
  const [seo, setSeo] = useState<Seo>(props.seo);
  const [entry, setEntry] = useState(props.entry);
  const [version, setVersion] = useState(props.entry.version);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<null | "save" | "act">(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [media, setMedia] = useState<MediaIndex>(props.media);
  const firstBlock = isPage ? (props.document as PageDocument).blocks[0]?.id : undefined;
  const [selected, setSelected] = useState<string>(props.initialSection ?? (isPage ? (firstBlock ?? "seo") : "settings"));
  const [mobileForm, setMobileForm] = useState(Boolean(props.initialSection));
  const [adding, setAdding] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | { title: string; body: string; action: string; run: () => void; destructive?: boolean }>(null);
  const formTop = useRef<HTMLDivElement>(null);

  const page = isPage ? (doc as PageDocument) : null;
  const template = isPage ? pageTemplates[props.pageKey] : null;

  const update = useCallback((next: PageDocument | SiteSettings) => {
    setDoc(next);
    setDirty(true);
  }, []);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const validate = useCallback((): boolean => {
    let errs: Record<string, string> = {};
    if (isPage) {
      const r = validatePage(props.pageKey as keyof typeof pageTemplates, doc);
      if (!r.ok) errs = issuesToErrors(r.issues);
    } else {
      const r = settingsSchema.safeParse(doc);
      if (!r.success) errs = issuesToErrors(r.error.issues.map((i) => ({ path: i.path.map(String), message: i.message })), "settings");
    }
    const s = seoSchema.safeParse(seo);
    if (!s.success) Object.assign(errs, issuesToErrors(s.error.issues.map((i) => ({ path: i.path.map(String), message: i.message })), "seo"));
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0]!;
      const m = /^blocks\.(\d+)/.exec(first);
      if (m && page) setSelected(page.blocks[Number(m[1])]?.id ?? selected);
      else if (first.startsWith("seo")) setSelected("seo");
      setFlash({ tone: "danger", title: "Some fields need fixing", body: `${Object.keys(errs).length === 1 ? "One field is" : `${Object.keys(errs).length} fields are`} marked in red. Nothing was saved.` });
      setMobileForm(true);
      return false;
    }
    return true;
  }, [isPage, props.pageKey, doc, seo, page, selected]);

  function handleError(e: ActionError) {
    if (e.code === "EDIT_CONFLICT") {
      setFlash({ tone: "warning", title: "Someone else saved this page", body: "Reload to see their changes. Copy anything you need first: reloading drops your unsaved edits.", conflict: true });
      return;
    }
    if (e.fields) setErrors(Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [props.kind === "settings" && !k.startsWith("seo") ? `settings.${k}` : k, v])));
    setFlash({ tone: "danger", title: e.code === "VALIDATION_FAILED" ? "Some fields need fixing" : "That did not work", body: e.message });
  }

  const save = useCallback(async () => {
    if (!validate()) return false;
    setBusy("save");
    const r = await saveDraftAction(props.pageKey, doc, seo, version);
    setBusy(null);
    if (!r.ok) {
      handleError(r.error);
      return false;
    }
    setVersion(r.data.version);
    setDirty(false);
    setErrors({});
    setEntry((e) => ({ ...e, version: r.data.version, hasChanges: true, status: e.status === "published" || e.status === "scheduled" || e.status === "archived" ? "draft" : e.status, draftUpdatedAt: new Date().toISOString() }));
    setFlash({ tone: "success", title: "Draft saved", body: entry.isLive ? "The live page has not changed. Publish when you are ready." : undefined });
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleError and entry.isLive are stable enough for a save
  }, [validate, props.pageKey, doc, seo, version]);

  // Cmd/Ctrl+S saves the draft.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!busy) void save();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [save, busy]);

  async function act(to: EntryStatus, scheduledFor?: string) {
    if ((dirty || to === "published" || to === "scheduled" || to === "in_review") && !validate()) return;
    setBusy("act");
    const r = dirty ? await saveAndTransitionAction(props.pageKey, doc, seo, version, to, scheduledFor) : await transitionAction(props.pageKey, to, scheduledFor);
    setBusy(null);
    if (!r.ok) return handleError(r.error);
    if ("version" in r.data && typeof r.data.version === "number") setVersion(r.data.version);
    setDirty(false);
    const messages: Partial<Record<EntryStatus, Flash>> = {
      published: { tone: "success", title: "Published", body: "The live page shows your changes now." },
      in_review: { tone: "info", title: "Sent for review", body: "A publisher will check it and publish it." },
      scheduled: { tone: "info", title: "Scheduled", body: scheduledFor ? `It goes live ${when(scheduledFor)}.` : undefined },
      draft: { tone: "info", title: entry.status === "scheduled" ? "Schedule cancelled" : entry.status === "archived" ? "Back to draft" : "Moved back to draft" },
      archived: { tone: "warning", title: "Unpublished", body: "The site shows the built-in version of this page until you publish again." },
    };
    setFlash(messages[to] ?? null);
    router.refresh();
    setEntry((e) => ({
      ...e,
      status: r.data.status,
      isLive: to === "published" ? true : to === "archived" ? false : e.isLive,
      hasChanges: to === "published" ? false : e.hasChanges || dirty,
      scheduledFor: to === "scheduled" ? (scheduledFor ?? null) : null,
    }));
  }

  async function openPreview() {
    if (dirty && !(await save())) return;
    setPreviewOpen(true);
  }

  const ctx = (idBase: string): EditorContext => ({ errors, media, idBase, addMedia: (item: MediaItem) => setMedia((m) => ({ ...m, [item.id]: { title: item.title, kind: item.kind, source: item.source, preview: item.preview } })) });

  // ---------------------------------------------------------------- outline operations (pages)
  function setBlocks(next: AnyBlock[]) {
    if (!page) return;
    update({ ...page, blocks: next });
  }
  function patchBlock(id: string, value: Record<string, unknown>) {
    if (!page) return;
    setBlocks(page.blocks.map((b) => (b.id === id ? (value as AnyBlock) : b)));
  }
  function addBlock(type: BlockType) {
    if (!page) return;
    const def = blocks[type];
    const created = { ...newItem(def.specs), ...def.create(), id: newBlockId(type), type } as AnyBlock;
    const at = page.blocks.findIndex((b) => b.id === selected);
    const next = page.blocks.slice();
    next.splice(at >= 0 ? at + 1 : next.length, 0, created);
    setBlocks(next);
    setSelected(created.id);
    setAdding(false);
    setMobileForm(true);
  }
  const requiredLeft = (b: AnyBlock) => !!template && (template.required as BlockType[]).includes(b.type) && (page?.blocks.filter((x) => x.type === b.type).length ?? 0) <= 1;

  const selectedIndex = page ? page.blocks.findIndex((b) => b.id === selected) : -1;
  const selectedBlock = selectedIndex >= 0 ? page!.blocks[selectedIndex]! : null;
  const blockHasError = (i: number) => Object.keys(errors).some((k) => k === `blocks.${i}` || k.startsWith(`blocks.${i}.`));
  const pageLevelError = errors["blocks"];

  const allowedToAdd = useMemo(() => {
    if (!template || !page) return [];
    const hasTitle = page.blocks.some((b) => TITLE_TYPES.includes(b.type));
    return (template.allowed as BlockType[]).filter((t) => !(TITLE_TYPES.includes(t) && hasTitle));
  }, [template, page]);

  // ---------------------------------------------------------------- primary actions
  const s = entry.status;
  const nothingToPublish = !dirty && !entry.hasChanges && entry.isLive && s === "published";
  let primary: React.ReactNode = null;
  const secondary: { label: string; run: () => void; destructive?: boolean }[] = [];
  if (props.canPublish) {
    if (s === "scheduled") {
      primary = (
        <Button onClick={() => act("draft")} loading={busy === "act"} variant="secondary">
          Cancel schedule
        </Button>
      );
    } else if (s === "archived" && !dirty) {
      primary = (
        <Button onClick={() => act("draft")} loading={busy === "act"}>
          Restore to draft
        </Button>
      );
    } else {
      primary = (
        <Button onClick={() => act("published")} loading={busy === "act"} loadingLabel="Publishing" disabled={nothingToPublish}>
          {nothingToPublish ? "Published" : "Publish"}
        </Button>
      );
      if (!nothingToPublish) secondary.push({ label: "Schedule for later", run: () => setScheduleOpen(true) });
      if (s === "in_review") secondary.push({ label: "Send back to draft", run: () => act("draft") });
      if (entry.isLive && s !== "archived")
        secondary.push({
          label: "Unpublish page",
          destructive: true,
          run: () =>
            setConfirm({
              title: "Unpublish this page?",
              body: "Visitors will see the built-in version of this page until you publish again. Your draft and history stay.",
              action: "Unpublish",
              destructive: true,
              run: () => act("archived"),
            }),
        });
    }
  } else {
    primary =
      s === "in_review" ? (
        <Button onClick={() => act("draft")} loading={busy === "act"} variant="secondary">
          Withdraw from review
        </Button>
      ) : s === "scheduled" ? null : (
        <Button onClick={() => act("in_review")} loading={busy === "act"} disabled={!dirty && !entry.hasChanges}>
          Submit for review
        </Button>
      );
  }

  const outlineItem = (id: string, label: string, sub: string, opts: { index?: number; hidden?: boolean; error?: boolean } = {}) => (
    <button
      type="button"
      onClick={() => {
        setSelected(id);
        setMobileForm(true);
        formTop.current?.scrollIntoView({ block: "nearest" });
      }}
      aria-current={selected === id ? "true" : undefined}
      className={cn(
        "flex min-h-14 w-full min-w-0 flex-1 items-center gap-3 rounded-input px-3 py-2 text-left transition-colors duration-[200ms]",
        selected === id ? "bg-pink-50" : "hover:bg-grey-100",
      )}
    >
      {opts.index !== undefined && <span className="tabular w-5 shrink-0 text-micro text-grey-500">{String(opts.index + 1).padStart(2, "0")}</span>}
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-small font-semibold", opts.hidden && "text-grey-500 line-through decoration-grey-300")}>{label}</span>
        <span className="block truncate text-micro text-grey-500">{sub}</span>
      </span>
      {opts.error && <span className="shrink-0 text-micro font-semibold text-danger-700">Fix</span>}
      {opts.hidden && <span className="shrink-0 text-micro text-grey-500">Hidden</span>}
    </button>
  );

  return (
    <div className="flex min-h-svh flex-col">
      {/* Top bar */}
      <div className="sticky top-0 z-30 border-b border-grey-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 md:px-6">
          <Link href="/admin/content" className="flex min-h-11 basis-full items-center gap-1 text-small font-semibold text-grey-700 hover:text-grey-950 md:basis-auto">
            <span aria-hidden="true">←</span> Content
          </Link>
          <div className="min-w-0 flex-1 basis-full sm:basis-0">
            <h1 className="truncate font-display text-[1.375rem] leading-tight">{entry.title}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <StatusBadge entry={entry} />
              <span className="text-micro text-grey-500" aria-live="polite">
                {busy === "save" ? "Saving…" : dirty ? "Unsaved changes" : entry.draftUpdatedAt ? `Draft saved ${when(entry.draftUpdatedAt)}${entry.draftUpdatedBy ? ` by ${entry.draftUpdatedBy}` : ""}` : ""}
              </span>
            </div>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {isPage && entry.path && (
              <Button variant="ghost" onClick={openPreview} disabled={busy !== null}>
                Preview
              </Button>
            )}
            <Button variant="secondary" onClick={save} loading={busy === "save"} loadingLabel="Saving" disabled={!dirty || busy !== null}>
              Save draft
            </Button>
            {primary}
            <MoreMenu
              items={[
                ...secondary,
                ...(entry.path ? [{ label: "View live page", href: entry.path }] : []),
                { label: "Version history", href: `/admin/content/pages/${props.pageKey}/history` },
              ]}
            />
          </div>
        </div>
        {flash && (
          <div className="mx-auto w-full max-w-7xl px-4 pb-3 md:px-6">
            <Notice
              tone={flash.tone}
              title={flash.title}
              action={
                flash.conflict ? (
                  <Button size="md" variant="secondary" onClick={() => window.location.reload()}>
                    Reload
                  </Button>
                ) : (
                  <button type="button" className="min-h-11 px-2 text-small font-semibold underline" onClick={() => setFlash(null)}>
                    Dismiss
                  </button>
                )
              }
            >
              {flash.body}
            </Notice>
          </div>
        )}
      </div>

      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 px-4 py-6 md:px-6 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-10">
        {/* Outline */}
        <nav aria-label="Sections" className={cn("lg:block", mobileForm ? "hidden" : "block")}>
          <div className="lg:sticky lg:top-28">
            {page ? (
              <>
                <p className="mb-2 px-3 text-small font-semibold text-grey-500">Sections</p>
                {pageLevelError && <p className="mb-2 px-3 text-small text-danger-700">{pageLevelError}</p>}
                <ol className="flex flex-col gap-0.5">
                  {page.blocks.map((b, i) => (
                    <li key={b.id} className="group flex items-center gap-0.5">
                      {outlineItem(b.id, blockTitle(b), blocks[b.type].label, { index: i, hidden: b.hidden, error: blockHasError(i) })}
                    </li>
                  ))}
                </ol>
                {allowedToAdd.length > 0 && (
                  <Button variant="ghost" className="mt-2 w-full justify-start" onClick={() => setAdding(true)}>
                    + Add a section
                  </Button>
                )}
                <div className="mt-4 border-t border-grey-200 pt-4">{outlineItem("seo", "Search and sharing", "Title, description, share image", { error: Object.keys(errors).some((k) => k.startsWith("seo")) })}</div>
              </>
            ) : (
              <ol className="flex flex-col gap-0.5">
                <li>{outlineItem("settings", "Site settings", "Banner, footer, contacts, social links", { error: Object.keys(errors).some((k) => k.startsWith("settings")) })}</li>
              </ol>
            )}
            <p className="mt-6 hidden px-3 text-micro text-grey-500 lg:block">Tip: press Ctrl+S or ⌘S to save a draft.</p>
          </div>
        </nav>

        {/* Form */}
        <div ref={formTop} className={cn("min-w-0 scroll-mt-32 lg:block", mobileForm ? "block" : "hidden")}>
          <button type="button" onClick={() => setMobileForm(false)} className="mb-4 flex min-h-11 items-center gap-1 text-small font-semibold text-grey-700 lg:hidden">
            <span aria-hidden="true">←</span> All sections
          </button>

          {selectedBlock && page && (
            <section aria-labelledby="section-title" className="surface">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-grey-200 px-5 py-4 md:px-6">
                <div className="min-w-0">
                  <p className="text-small font-semibold text-grey-500">
                    Section {selectedIndex + 1} of {page.blocks.length}
                  </p>
                  <h2 id="section-title" className="mt-1 font-display text-[1.5rem] leading-tight">
                    {blocks[selectedBlock.type].label}
                  </h2>
                  <p className="mt-1 text-small text-grey-500">{blocks[selectedBlock.type].description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <OutlineButton label="Move section up" disabled={selectedIndex === 0} onClick={() => setBlocks(move(page.blocks, selectedIndex, selectedIndex - 1))}>
                    <Up />
                  </OutlineButton>
                  <OutlineButton label="Move section down" disabled={selectedIndex === page.blocks.length - 1} onClick={() => setBlocks(move(page.blocks, selectedIndex, selectedIndex + 1))}>
                    <Down />
                  </OutlineButton>
                  <Button variant="ghost" onClick={() => patchBlock(selectedBlock.id, { ...selectedBlock, hidden: !selectedBlock.hidden })} disabled={requiredLeft(selectedBlock) && !selectedBlock.hidden}>
                    {selectedBlock.hidden ? "Show on page" : "Hide from page"}
                  </Button>
                  {!requiredLeft(selectedBlock) && (
                    <OutlineButton
                      label="Remove section"
                      onClick={() =>
                        setConfirm({
                          title: `Remove ${blocks[selectedBlock.type].label}?`,
                          body: "It leaves your draft now. The live page keeps it until you publish. You can also hide a section instead of removing it.",
                          action: "Remove section",
                          destructive: true,
                          run: () => {
                            const next = page.blocks.filter((b) => b.id !== selectedBlock.id);
                            setBlocks(next);
                            setSelected(next[Math.max(0, selectedIndex - 1)]?.id ?? "seo");
                          },
                        })
                      }
                    >
                      <Trash />
                    </OutlineButton>
                  )}
                </div>
              </header>
              {selectedBlock.hidden && (
                <div className="px-5 pt-4 md:px-6">
                  <Notice tone="info" title="This section is hidden">
                    Visitors will not see it. Your words stay here for later.
                  </Notice>
                </div>
              )}
              <div className="px-5 py-6 md:px-6">
                <Fields key={selectedBlock.id} specs={blocks[selectedBlock.type].specs} value={selectedBlock as Record<string, unknown>} path={`blocks.${selectedIndex}`} ctx={ctx(selectedBlock.id)} onChange={(v) => patchBlock(selectedBlock.id, v)} />
              </div>
            </section>
          )}

          {selected === "seo" && (
            <section aria-labelledby="seo-title" className="surface">
              <header className="border-b border-grey-200 px-5 py-4 md:px-6">
                <h2 id="seo-title" className="font-display text-[1.5rem] leading-tight">
                  Search and sharing
                </h2>
                <p className="mt-1 text-small text-grey-500">How this page appears on Google and when shared on WhatsApp, LinkedIn or X. Empty fields use the built-in text.</p>
              </header>
              <div className="px-5 py-6 md:px-6">
                <Fields
                  specs={seoSpecs}
                  value={{ title: "", description: "", image: null, ...seo }}
                  path="seo"
                  ctx={ctx("seo")}
                  onChange={(v) => {
                    setSeo(v as Seo);
                    setDirty(true);
                  }}
                />
                <SearchPreview title={seo.title || entry.title} description={seo.description || ""} path={entry.path ?? "/"} />
              </div>
            </section>
          )}

          {props.kind === "settings" && selected === "settings" && (
            <section aria-labelledby="settings-title" className="surface">
              <header className="border-b border-grey-200 px-5 py-4 md:px-6">
                <h2 id="settings-title" className="font-display text-[1.5rem] leading-tight">
                  Site settings
                </h2>
                <p className="mt-1 text-small text-grey-500">Shown on every page: the announcement banner, the footer and your contact details.</p>
              </header>
              <div className="px-5 py-6 md:px-6">
                <Fields specs={settingsSpecs} value={doc as Record<string, unknown>} path="settings" ctx={ctx("settings")} onChange={(v) => update(v as SiteSettings)} />
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Add a section */}
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a section" description="It goes after the section you have open. You can move it afterwards." size="lg">
        <ul className="grid gap-3 sm:grid-cols-2">
          {allowedToAdd.map((t) => (
            <li key={t}>
              <button type="button" onClick={() => addBlock(t)} className="flex h-full w-full flex-col items-start rounded-card border border-grey-200 p-4 text-left transition-colors duration-[200ms] hover:border-burgundy-700 hover:bg-pink-50">
                <span className="font-semibold">{blocks[t].label}</span>
                <span className="mt-1 text-small text-grey-500">{blocks[t].description}</span>
              </button>
            </li>
          ))}
        </ul>
      </Dialog>

      {/* Schedule */}
      <ScheduleDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} busy={busy === "act"} onSchedule={(iso) => act("scheduled", iso).then(() => setScheduleOpen(false))} />

      {/* Preview */}
      {isPage && <PreviewDialog open={previewOpen} onClose={() => setPreviewOpen(false)} pageKey={props.pageKey} version={version} title={entry.title} />}

      {/* Confirm */}
      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm?.title ?? ""}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Keep it
            </Button>
            <Button
              variant={confirm?.destructive ? "destructive" : "primary"}
              onClick={() => {
                confirm?.run();
                setConfirm(null);
              }}
            >
              {confirm?.action}
            </Button>
          </>
        }
      >
        <p className="text-grey-700">{confirm?.body}</p>
      </Dialog>
    </div>
  );
}

function OutlineButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="flex size-11 items-center justify-center rounded-input text-grey-700 transition-colors duration-[200ms] hover:bg-grey-100 hover:text-grey-950 disabled:opacity-30">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  );
}

function MoreMenu({ items }: { items: ({ label: string; run: () => void; destructive?: boolean } | { label: string; href: string })[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="flex size-11 items-center justify-center rounded-input text-grey-700 hover:bg-grey-100" aria-label="More actions">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <path d="M6 12h.01M12 12h.01M18 12h.01" />
        </svg>
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 z-40 mt-1 min-w-56 overflow-hidden rounded-card border border-grey-200 bg-white py-1 shadow-xl">
          {items.map((it) => (
            <li key={it.label} role="none">
              {"href" in it ? (
                <Link role="menuitem" href={it.href} target={it.href.startsWith("/admin") ? undefined : "_blank"} className="flex min-h-11 items-center px-4 text-small hover:bg-grey-100" onClick={() => setOpen(false)}>
                  {it.label}
                  {!it.href.startsWith("/admin") && <span className="sr-only"> (opens in a new tab)</span>}
                </Link>
              ) : (
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    it.run();
                  }}
                  className={cn("flex min-h-11 w-full items-center px-4 text-left text-small hover:bg-grey-100", it.destructive && "text-danger-700")}
                >
                  {it.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SearchPreview({ title, description, path }: { title: string; description: string; path: string }) {
  return (
    <div className="mt-8 rounded-card bg-porcelain p-4">
      <p className="text-small font-semibold text-grey-500">Search result preview</p>
      <p className="mt-3 truncate text-small text-grey-700">thelmasays.com{path === "/" ? "" : path}</p>
      <p className="mt-0.5 truncate text-[1.125rem] text-info-700">{title} | ThelmaSays</p>
      <p className="mt-0.5 line-clamp-2 text-small text-grey-700">{description || "Uses the built-in description."}</p>
    </div>
  );
}

function ScheduleDialog({ open, onClose, onSchedule, busy }: { open: boolean; onClose: () => void; onSchedule: (iso: string) => void; busy: boolean }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Schedule for later"
      description="The page goes live automatically at this time, Lagos time."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={busy}
            loadingLabel="Scheduling"
            onClick={() => {
              if (!value || new Date(value).getTime() < Date.now() + 60_000) return setError("Pick a time in the future.");
              setError(null);
              onSchedule(value);
            }}
          >
            Schedule
          </Button>
        </>
      }
    >
      <Field id="schedule-at" label="Publish on" error={error ?? undefined}>
        <DateTimePicker
          id="schedule-at"
          futureOnly
          clearable={false}
          value={value}
          onChange={(v) => {
            setValue(v);
            setError(null);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "schedule-at-error" : undefined}
        />
      </Field>
    </Dialog>
  );
}

const devices = [
  { key: "mobile", label: "Phone", width: 390 },
  { key: "tablet", label: "Tablet", width: 768 },
  { key: "desktop", label: "Desktop", width: 1280 },
] as const;

/** WEB-003: the saved draft at phone, tablet and desktop widths. */
function PreviewDialog({ open, onClose, pageKey, version, title }: { open: boolean; onClose: () => void; pageKey: string; version: number; title: string }) {
  const [device, setDevice] = useState<(typeof devices)[number]["key"]>("mobile");
  const [box, setBox] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !area.current) return;
    const el = area.current;
    const ro = new ResizeObserver(() => setBox(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);
  const d = devices.find((x) => x.key === device)!;
  const scale = box ? Math.min(1, (box - 16) / d.width) : 1;
  return (
    <Dialog open={open} onClose={onClose} title={`Preview: ${title}`} description="Your saved draft, exactly as visitors will see it once published." size="xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Screen size" className="flex gap-1 rounded-input bg-grey-100 p-1">
          {devices.map((x) => (
            <button
              key={x.key}
              type="button"
              aria-pressed={device === x.key}
              onClick={() => setDevice(x.key)}
              className={cn("min-h-10 rounded-[calc(var(--radius-input)-2px)] px-4 text-small font-semibold", device === x.key ? "bg-white shadow-sm" : "text-grey-700")}
            >
              {x.label}
            </button>
          ))}
        </div>
        <ButtonLink href={`/preview/${pageKey}`} target="_blank" variant="ghost">
          Open in a new tab
        </ButtonLink>
      </div>
      <div ref={area} className="flex justify-center overflow-hidden rounded-card bg-grey-100 p-2" style={{ height: "min(70svh, 52rem)" }}>
        {open && (
          <div style={{ width: d.width * scale, height: "100%" }}>
            <iframe
              key={`${device}-${version}`}
              title={`${title} preview, ${d.label.toLowerCase()} width`}
              src={`/preview/${pageKey}?v=${version}`}
              className="origin-top-left rounded-input border-0 bg-white shadow"
              style={{ width: d.width, height: `${100 / scale}%`, transform: `scale(${scale})` }}
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}
