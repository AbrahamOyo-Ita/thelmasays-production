"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { DateTimePicker } from "@/components/ui/date-picker";
import { NumberStepper } from "@/components/ui/controls";
import type { FieldSpec } from "@/domain/cms/fields";
import type { MediaIndex, MediaItem } from "@/domain/cms/media-types";
import { emphasisParts, plainText } from "@/domain/cms/text";
import { Counter, MediaThumb, ProviderBadge, Switch } from "./ui";
import { MediaPicker } from "./media-picker";

export type { MediaIndex };

export type EditorContext = {
  errors: Record<string, string>;
  media: MediaIndex;
  addMedia: (item: MediaItem) => void;
  /** Base for input ids, unique per section. */
  idBase: string;
};

type Rec = Record<string, unknown>;

export function defaultFor(spec: FieldSpec): unknown {
  switch (spec.kind) {
    case "text":
    case "textarea":
    case "headline":
    case "richtext":
    case "datetime":
      return "";
    case "link":
      return { label: "", href: "" };
    case "media":
      return null;
    case "select":
      return spec.options[0]?.value ?? "";
    case "toggle":
      return false;
    case "number":
      return spec.min;
    case "strings":
      return [];
    case "list":
      return [];
  }
}

export function newItem(fields: FieldSpec[]): Rec {
  return Object.fromEntries(fields.map((f) => [f.key, defaultFor(f)]));
}

function errorFor(ctx: EditorContext, path: string): string | undefined {
  return ctx.errors[path];
}

function describedBy(id: string, error?: string, help?: string) {
  return error ? `${id}-error` : help ? `${id}-hint` : undefined;
}

export function Fields({ specs, value, onChange, path, ctx }: { specs: readonly FieldSpec[]; value: Rec; onChange: (v: Rec) => void; path: string; ctx: EditorContext }) {
  return (
    <div className="flex flex-col gap-6">
      {specs.map((s) => (
        <FieldEditor key={s.key} spec={s} value={value[s.key]} path={`${path}.${s.key}`} ctx={ctx} onChange={(v) => onChange({ ...value, [s.key]: v })} />
      ))}
    </div>
  );
}

export function FieldEditor({ spec, value, onChange, path, ctx }: { spec: FieldSpec; value: unknown; onChange: (v: unknown) => void; path: string; ctx: EditorContext }) {
  const id = `${ctx.idBase}-${path.replace(/[^a-z0-9]+/gi, "-")}`;
  const error = errorFor(ctx, path);
  switch (spec.kind) {
    case "text":
    case "textarea":
    case "headline":
    case "richtext": {
      const v = typeof value === "string" ? value : "";
      const multiline = spec.kind === "textarea" || spec.kind === "richtext";
      const help = spec.help ?? (spec.kind === "richtext" ? "Leave a blank line between paragraphs. Start a line with - for a list. **bold**, *italic*, [link text](/page)." : undefined);
      return (
        <Field
          id={id}
          label={
            <span className="flex w-full items-center justify-between gap-3">
              <span>
                {spec.label}
                {!spec.required && <span className="ml-1.5 font-normal text-grey-500">(optional)</span>}
              </span>
              <Counter value={v.length} max={spec.max} />
            </span>
          }
          hint={help}
          error={error}
        >
          {multiline ? (
            <Textarea id={id} value={v} rows={spec.kind === "richtext" ? 8 : spec.kind === "textarea" ? (spec.rows ?? 3) : 3} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, error, help)} />
          ) : (
            <Input id={id} value={v} placeholder={spec.kind === "text" ? spec.placeholder : undefined} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, error, help)} />
          )}
          {spec.kind === "headline" && v.includes("*") && (
            <p className="rounded-input bg-porcelain px-3 py-2 font-display text-[1.125rem] leading-snug" aria-label="Preview">
              {emphasisParts(v).map((p, i) => (typeof p === "string" ? <span key={i}>{p}</span> : <em key={i} className="serif-em">{p.em}</em>))}
            </p>
          )}
        </Field>
      );
    }
    case "link": {
      const v = (value && typeof value === "object" ? value : { label: "", href: "" }) as { label: string; href: string };
      const le = errorFor(ctx, `${path}.label`);
      const he = errorFor(ctx, `${path}.href`);
      return (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-small font-semibold">
            {spec.label}
            {!spec.required && <span className="ml-1.5 font-normal text-grey-500">(optional)</span>}
          </legend>
          {spec.help && <p className="-mt-1 text-small text-grey-500">{spec.help}</p>}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Field id={`${id}-label`} label={<span className="font-normal text-grey-700">Text</span>} error={le}>
              <Input id={`${id}-label`} value={v.label} maxLength={60} onChange={(e) => onChange({ ...v, label: e.target.value })} aria-invalid={Boolean(le)} />
            </Field>
            <Field id={`${id}-href`} label={<span className="font-normal text-grey-700">Goes to</span>} error={he}>
              <Input id={`${id}-href`} value={v.href} placeholder="/contact or https://..." inputMode="url" onChange={(e) => onChange({ ...v, href: e.target.value.trim() })} aria-invalid={Boolean(he)} />
            </Field>
          </div>
        </fieldset>
      );
    }
    case "media":
      return <MediaField id={id} spec={spec} value={typeof value === "string" ? value : null} onChange={onChange} ctx={ctx} error={error} />;
    case "select":
      return (
        <Field id={id} label={spec.label} hint={spec.help} error={error}>
          <Select id={id} value={String(value ?? "")} onChange={onChange} options={spec.options} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, error, spec.help)} />
        </Field>
      );
    case "toggle":
      return <Switch id={id} checked={Boolean(value)} onChange={onChange} label={spec.label} help={spec.help} />;
    case "number":
      return (
        <Field id={id} label={spec.label} hint={spec.help} error={error}>
          <NumberStepper id={id} value={typeof value === "number" ? value : ""} min={spec.min} max={spec.max} onChange={onChange} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, error, spec.help)} />
        </Field>
      );
    case "datetime":
      return (
        <Field id={id} label={spec.label} hint={spec.help} error={error}>
          <div className="max-w-sm">
            <DateTimePicker id={id} value={typeof value === "string" ? value : ""} onChange={onChange} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, error, spec.help)} />
          </div>
        </Field>
      );
    case "strings":
      return <StringsField id={id} spec={spec} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} ctx={ctx} path={path} error={error} />;
    case "list":
      return <ListField id={id} spec={spec} value={Array.isArray(value) ? (value as Rec[]) : []} onChange={onChange} ctx={ctx} path={path} error={error} />;
  }
}

function MediaField({ id, spec, value, onChange, ctx, error }: { id: string; spec: Extract<FieldSpec, { kind: "media" }>; value: string | null; onChange: (v: unknown) => void; ctx: EditorContext; error?: string }) {
  const [open, setOpen] = useState(false);
  const info = value ? ctx.media[value] : undefined;
  const noun = spec.accept === "image" ? "image" : spec.accept === "video" ? "video" : "image or video";
  return (
    <div className="flex flex-col gap-2">
      <p id={`${id}-label`} className="text-small font-semibold">
        {spec.label}
      </p>
      <div className={cn("flex flex-col gap-4 rounded-card border p-3 sm:flex-row sm:items-center", error ? "border-danger-700 bg-danger-50" : "border-grey-200")}>
        <MediaThumb media={info?.preview ?? null} className="aspect-[4/3] w-full shrink-0 rounded-input sm:w-36" />
        <div className="min-w-0 flex-1">
          {value ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {info && <ProviderBadge kind={info.kind} source={info.source} />}
                {info?.builtin && <span className="text-micro text-grey-500">Built into the site</span>}
              </div>
              <p className="mt-1 line-clamp-2 text-small font-semibold">{info?.title ?? "Archived or missing item"}</p>
            </>
          ) : (
            <p className="text-small text-grey-500">No {noun} chosen. {spec.accept === "video" ? "" : "The section shows its colour artwork instead."}</p>
          )}
          {spec.help && <p className="mt-1 text-small text-grey-500">{spec.help}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(true)} aria-describedby={`${id}-label`}>
              {value ? "Change" : `Choose ${noun}`}
            </Button>
            {value && (
              <Button type="button" variant="ghost" onClick={() => onChange(null)} aria-describedby={`${id}-label`}>
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      {error && <p className="text-small text-danger-700">{error}</p>}
      <MediaPicker
        open={open}
        onClose={() => setOpen(false)}
        accept={spec.accept}
        onPick={(item) => {
          ctx.addMedia(item);
          onChange(item.id);
        }}
      />
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="flex size-11 items-center justify-center rounded-input text-grey-700 transition-colors duration-[200ms] hover:bg-grey-100 hover:text-grey-950 disabled:opacity-30">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  );
}

export const Up = () => <path d="M12 19V5M6 11l6-6 6 6" />;
export const Down = () => <path d="M12 5v14M6 13l6 6 6-6" />;
export const Trash = () => <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />;

export function move<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length) return arr;
  const next = arr.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x!);
  return next;
}

function StringsField({ id, spec, value, onChange, ctx, path, error }: { id: string; spec: Extract<FieldSpec, { kind: "strings" }>; value: string[]; onChange: (v: unknown) => void; ctx: EditorContext; path: string; error?: string }) {
  return (
    <fieldset>
      <legend className="text-small font-semibold">{spec.label}</legend>
      {spec.help && <p className="mt-1 text-small text-grey-500">{spec.help}</p>}
      <ol className="mt-3 flex flex-col gap-2">
        {value.map((s, i) => {
          const e = errorFor(ctx, `${path}.${i}`);
          return (
            <li key={i}>
              <div className="flex items-center gap-1">
                <label htmlFor={`${id}-${i}`} className="sr-only">
                  {spec.itemLabel} {i + 1}
                </label>
                <Input id={`${id}-${i}`} value={s} maxLength={spec.itemMax + 20} onChange={(ev) => onChange(value.map((x, j) => (j === i ? ev.target.value : x)))} aria-invalid={Boolean(e)} />
                <IconButton label={`Move ${spec.itemLabel.toLowerCase()} ${i + 1} up`} disabled={i === 0} onClick={() => onChange(move(value, i, i - 1))}>
                  <Up />
                </IconButton>
                <IconButton label={`Move ${spec.itemLabel.toLowerCase()} ${i + 1} down`} disabled={i === value.length - 1} onClick={() => onChange(move(value, i, i + 1))}>
                  <Down />
                </IconButton>
                <IconButton label={`Remove ${spec.itemLabel.toLowerCase()} ${i + 1}`} disabled={value.length <= spec.min} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                  <Trash />
                </IconButton>
              </div>
              {e && <p className="mt-1 text-small text-danger-700">{e}</p>}
            </li>
          );
        })}
      </ol>
      {error && <p className="mt-2 text-small text-danger-700">{error}</p>}
      {value.length < spec.max && (
        <Button type="button" variant="ghost" className="mt-2 -ml-3" onClick={() => onChange([...value, ""])}>
          + Add {spec.itemLabel.toLowerCase()}
        </Button>
      )}
    </fieldset>
  );
}

function itemTitle(spec: Extract<FieldSpec, { kind: "list" }>, item: Rec, i: number): string {
  const t = item[spec.titleKey];
  if (typeof t === "string" && t.trim()) return plainText(t);
  if (t && typeof t === "object" && "label" in t && typeof t.label === "string" && t.label.trim()) return t.label;
  return `${spec.itemLabel} ${i + 1}`;
}

function ListField({ id, spec, value, onChange, ctx, path, error }: { id: string; spec: Extract<FieldSpec, { kind: "list" }>; value: Rec[]; onChange: (v: unknown) => void; ctx: EditorContext; path: string; error?: string }) {
  const [openIdx, setOpenIdx] = useState<number | null>(value.length === 1 ? 0 : null);
  const hasError = (i: number) => Object.keys(ctx.errors).some((k) => k.startsWith(`${path}.${i}.`) || k === `${path}.${i}`);
  return (
    <fieldset>
      <div className="flex items-baseline justify-between gap-3">
        <legend className="text-small font-semibold">{spec.label}</legend>
        <span className="tabular text-micro text-grey-500">
          {value.length} of {spec.max}
        </span>
      </div>
      {spec.help && <p className="mt-1 text-small text-grey-500">{spec.help}</p>}
      <ol className="mt-3 flex flex-col gap-2">
        {value.map((item, i) => {
          const open = openIdx === i;
          const bad = hasError(i);
          return (
            <li key={i} className={cn("rounded-card border bg-white", bad ? "border-danger-700" : open ? "border-grey-300" : "border-grey-200")}>
              <div className="flex items-center gap-1 pr-1">
                <button type="button" onClick={() => setOpenIdx(open ? null : i)} aria-expanded={open} aria-controls={`${id}-item-${i}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-4 text-left">
                  <span className="tabular text-micro text-grey-500">{String(i + 1).padStart(2, "0")}</span>
                  <span className="truncate text-small font-semibold">{itemTitle(spec, item, i)}</span>
                  {bad && <span className="shrink-0 text-micro font-semibold text-danger-700">Needs a fix</span>}
                  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className={cn("ml-auto shrink-0 text-grey-500 transition-transform duration-[200ms]", open && "rotate-180")}>
                    <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
                <IconButton label={`Move ${itemTitle(spec, item, i)} up`} disabled={i === 0} onClick={() => { onChange(move(value, i, i - 1)); setOpenIdx(open ? i - 1 : openIdx); }}>
                  <Up />
                </IconButton>
                <IconButton label={`Move ${itemTitle(spec, item, i)} down`} disabled={i === value.length - 1} onClick={() => { onChange(move(value, i, i + 1)); setOpenIdx(open ? i + 1 : openIdx); }}>
                  <Down />
                </IconButton>
                <IconButton label={`Remove ${itemTitle(spec, item, i)}`} disabled={value.length <= spec.min} onClick={() => { onChange(value.filter((_, j) => j !== i)); setOpenIdx(null); }}>
                  <Trash />
                </IconButton>
              </div>
              {open && (
                <div id={`${id}-item-${i}`} className="border-t border-grey-200 px-4 py-5">
                  <Fields specs={spec.fields} value={item} path={`${path}.${i}`} ctx={ctx} onChange={(v) => onChange(value.map((x, j) => (j === i ? v : x)))} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {error && <p className="mt-2 text-small text-danger-700">{error}</p>}
      {value.length < spec.max && (
        <Button
          type="button"
          variant="ghost"
          className="mt-2 -ml-3"
          onClick={() => {
            onChange([...value, newItem(spec.fields)]);
            setOpenIdx(value.length);
          }}
        >
          + Add {spec.itemLabel.toLowerCase()}
        </Button>
      )}
    </fieldset>
  );
}
