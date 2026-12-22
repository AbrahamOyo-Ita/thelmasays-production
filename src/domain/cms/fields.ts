import { z } from "zod";
import { SAFE_HREF } from "./text";

/**
 * One definition per field gives both the Zod schema (server validation, render types) and the editor spec
 * (label, help, limits). Shared by the admin editor and the server, so they cannot drift (WEB-001).
 */

/** Library media id, or a built-in site asset ("builtin:hero-portrait"). */
export const mediaRefSchema = z.union([z.uuid(), z.string().regex(/^builtin:[a-z0-9-]+$/)]);
export type MediaRef = z.infer<typeof mediaRefSchema>;

export const hrefSchema = z.string().trim().max(300).regex(SAFE_HREF, "Use a link that starts with /, https://, mailto: or tel:");

export type MediaAccept = "image" | "video" | "any";

export type FieldSpec =
  | { kind: "text"; key: string; label: string; max: number; required: boolean; help?: string; placeholder?: string }
  | { kind: "textarea"; key: string; label: string; max: number; required: boolean; help?: string; rows?: number }
  | { kind: "headline"; key: string; label: string; max: number; required: boolean; help?: string }
  | { kind: "richtext"; key: string; label: string; max: number; required: boolean; help?: string }
  | { kind: "link"; key: string; label: string; required: boolean; help?: string }
  | { kind: "media"; key: string; label: string; accept: MediaAccept; help?: string }
  | { kind: "select"; key: string; label: string; options: readonly { value: string; label: string }[]; help?: string }
  | { kind: "toggle"; key: string; label: string; help?: string }
  | { kind: "number"; key: string; label: string; min: number; max: number; help?: string }
  | { kind: "datetime"; key: string; label: string; help?: string }
  | { kind: "strings"; key: string; label: string; itemLabel: string; itemMax: number; min: number; max: number; help?: string }
  | { kind: "list"; key: string; label: string; itemLabel: string; titleKey: string; min: number; max: number; fields: FieldSpec[]; help?: string };

export type FieldDef<K extends string = string, S extends z.ZodType = z.ZodType> = { key: K; schema: S; spec: FieldSpec };

type Opts = { help?: string; required?: boolean };

const str = (max: number, required: boolean, label: string) =>
  required ? z.string().trim().min(1, `${label} is required.`).max(max, `Keep ${label.toLowerCase()} to ${max} characters.`) : z.string().trim().max(max, `Keep ${label.toLowerCase()} to ${max} characters.`);

export const f = {
  text: <K extends string>(key: K, label: string, max: number, o: Opts & { placeholder?: string } = {}) =>
    ({ key, schema: str(max, o.required ?? false, label), spec: { kind: "text", key, label, max, required: o.required ?? false, help: o.help, placeholder: o.placeholder } }) satisfies FieldDef<K>,
  textarea: <K extends string>(key: K, label: string, max: number, o: Opts & { rows?: number } = {}) =>
    ({ key, schema: str(max, o.required ?? false, label), spec: { kind: "textarea", key, label, max, required: o.required ?? false, help: o.help, rows: o.rows } }) satisfies FieldDef<K>,
  headline: <K extends string>(key: K, label: string, max: number, o: Opts = {}) =>
    ({
      key,
      schema: str(max, o.required ?? true, label),
      spec: { kind: "headline", key, label, max, required: o.required ?? true, help: o.help ?? "Wrap words in *stars* to set them in italic burgundy." },
    }) satisfies FieldDef<K>,
  richtext: <K extends string>(key: K, label: string, max: number, o: Opts = {}) =>
    ({
      key,
      schema: str(max, o.required ?? false, label),
      spec: { kind: "richtext", key, label, max, required: o.required ?? false, help: o.help },
    }) satisfies FieldDef<K>,
  link: <K extends string>(key: K, label: string, o: Opts = {}) =>
    ({
      key,
      schema: o.required
        ? z.object({ label: str(40, true, "Button text"), href: hrefSchema })
        : z.object({ label: z.string().trim().max(40), href: z.union([z.literal(""), hrefSchema]) }),
      spec: { kind: "link", key, label, required: o.required ?? false, help: o.help },
    }) satisfies FieldDef<K>,
  media: <K extends string>(key: K, label: string, accept: MediaAccept, o: Opts = {}) =>
    ({ key, schema: mediaRefSchema.nullable(), spec: { kind: "media", key, label, accept, help: o.help } }) satisfies FieldDef<K>,
  select: <K extends string, const V extends readonly [string, ...string[]]>(key: K, label: string, options: { [I in keyof V]: { value: V[I]; label: string } }, o: Opts = {}) =>
    ({
      key,
      schema: z.enum(options.map((x) => x.value) as unknown as V),
      spec: { kind: "select", key, label, options, help: o.help },
    }) satisfies FieldDef<K>,
  toggle: <K extends string>(key: K, label: string, o: Opts = {}) => ({ key, schema: z.boolean(), spec: { kind: "toggle", key, label, help: o.help } }) satisfies FieldDef<K>,
  number: <K extends string>(key: K, label: string, min: number, max: number, o: Opts = {}) =>
    ({ key, schema: z.number().int().min(min).max(max), spec: { kind: "number", key, label, min, max, help: o.help } }) satisfies FieldDef<K>,
  datetime: <K extends string>(key: K, label: string, o: Opts = {}) =>
    ({ key, schema: z.union([z.literal(""), z.iso.datetime({ offset: true })]), spec: { kind: "datetime", key, label, help: o.help } }) satisfies FieldDef<K>,
  strings: <K extends string>(key: K, label: string, o: Opts & { itemLabel: string; itemMax: number; min?: number; max: number }) =>
    ({
      key,
      schema: z.array(str(o.itemMax, true, o.itemLabel)).min(o.min ?? 0).max(o.max),
      spec: { kind: "strings", key, label, itemLabel: o.itemLabel, itemMax: o.itemMax, min: o.min ?? 0, max: o.max, help: o.help },
    }) satisfies FieldDef<K>,
  list: <K extends string, const F extends readonly FieldDef[]>(
    key: K,
    label: string,
    o: { itemLabel: string; titleKey: F[number]["key"]; min?: number; max: number; help?: string },
    fields: F,
  ) =>
    ({
      key,
      schema: z.array(shapeOf(fields)).min(o.min ?? 0, `Add at least ${o.min} ${o.itemLabel.toLowerCase()}.`).max(o.max, `Keep it to ${o.max} or fewer.`),
      spec: { kind: "list", key, label, itemLabel: o.itemLabel, titleKey: o.titleKey, min: o.min ?? 0, max: o.max, fields: fields.map((x) => x.spec), help: o.help },
    }) satisfies FieldDef<K>,
};

type ShapeOf<F extends readonly FieldDef[]> = { [D in F[number] as D["key"]]: D["schema"] };

export function shapeOf<const F extends readonly FieldDef[]>(fields: F): z.ZodObject<ShapeOf<F>> {
  const shape: Record<string, z.ZodType> = {};
  for (const d of fields) shape[d.key] = d.schema;
  return z.object(shape) as unknown as z.ZodObject<ShapeOf<F>>;
}

/** Every media id referenced by a value, walking the field specs (for usage and render lookups). */
export function collectMedia(specs: readonly FieldSpec[], value: Record<string, unknown>, out: Set<string>): void {
  for (const s of specs) {
    const v = value[s.key];
    if (s.kind === "media" && typeof v === "string") out.add(v);
    if (s.kind === "list" && Array.isArray(v)) for (const item of v) if (item && typeof item === "object") collectMedia(s.fields, item as Record<string, unknown>, out);
  }
}
