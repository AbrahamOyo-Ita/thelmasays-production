import { blocks, isBlockType } from "./blocks";
import { plainText } from "./text";
import type { FieldSpec } from "./fields";

/**
 * WEB-015: where is a media item placed? Walks page drafts, live revisions, SEO and site settings, and names
 * each place the way an editor thinks of it: "Home › Featured work › Friday Turnup".
 */

export type Placement = {
  entryKey: string;
  entryTitle: string;
  blockId: string | null;
  section: string;
  field: string;
  live: boolean;
  draft: boolean;
};

export type UsageSource = { key: string; title: string; draft: unknown; draftSeo: unknown; live: unknown; liveSeo: unknown };

type Hit = { blockId: string | null; section: string; field: string };

function walkFields(specs: readonly FieldSpec[], value: Record<string, unknown>, id: string, prefix: string, hits: Hit[], blockId: string | null, section: string) {
  for (const s of specs) {
    const v = value[s.key];
    if (s.kind === "media" && v === id) hits.push({ blockId, section, field: prefix ? `${prefix} › ${s.label}` : s.label });
    if (s.kind === "list" && Array.isArray(v)) {
      v.forEach((item, i) => {
        if (!item || typeof item !== "object") return;
        const rec = item as Record<string, unknown>;
        const t = rec[s.titleKey];
        const name = typeof t === "string" && t ? plainText(t) : t && typeof t === "object" && "label" in t && typeof t.label === "string" && t.label ? t.label : `${s.itemLabel} ${i + 1}`;
        walkFields(s.fields, rec, id, prefix ? `${prefix} › ${name}` : name, hits, blockId, section);
      });
    }
  }
}

function hitsIn(doc: unknown, seo: unknown, id: string, settingsSpecs?: readonly FieldSpec[]): Hit[] {
  const hits: Hit[] = [];
  if (settingsSpecs && doc && typeof doc === "object") walkFields(settingsSpecs, doc as Record<string, unknown>, id, "", hits, null, "Site settings");
  const list = (doc as { blocks?: unknown })?.blocks;
  if (Array.isArray(list)) {
    for (const b of list) {
      const type = (b as { type?: unknown })?.type;
      if (!isBlockType(type)) continue;
      const def = blocks[type];
      const rec = b as Record<string, unknown>;
      const heading = typeof rec.title === "string" && rec.title ? plainText(rec.title) : typeof rec.label === "string" && rec.label ? rec.label : "";
      walkFields(def.specs, rec, id, "", hits, typeof rec.id === "string" ? rec.id : null, heading && heading !== def.label ? `${def.label}: ${heading}` : def.label);
    }
  }
  if (seo && typeof seo === "object" && (seo as { image?: unknown }).image === id) hits.push({ blockId: null, section: "Search and sharing", field: "Share image" });
  return hits;
}

export function findUsage(id: string, sources: UsageSource[], settingsSpecs: readonly FieldSpec[]): Placement[] {
  const out: Placement[] = [];
  for (const src of sources) {
    const isSettings = src.key === "site";
    const live = hitsIn(src.live, src.liveSeo, id, isSettings ? settingsSpecs : undefined);
    const draft = hitsIn(src.draft ?? src.live, src.draftSeo ?? src.liveSeo, id, isSettings ? settingsSpecs : undefined);
    const keyOf = (h: Hit) => `${h.blockId}|${h.section}|${h.field}`;
    const merged = new Map<string, Placement>();
    for (const h of live) merged.set(keyOf(h), { entryKey: src.key, entryTitle: src.title, ...h, live: true, draft: false });
    for (const h of draft) {
      const k = keyOf(h);
      const existing = merged.get(k);
      if (existing) existing.draft = true;
      else merged.set(k, { entryKey: src.key, entryTitle: src.title, ...h, live: false, draft: true });
    }
    out.push(...merged.values());
  }
  return out;
}
