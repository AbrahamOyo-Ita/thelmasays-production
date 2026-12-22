/**
 * Content text formats (WEB-001). No HTML is ever stored or rendered from content.
 * - Headline: `*word*` marks the italic burgundy accent.
 * - Rich text: paragraphs, `## ` headings, `- ` lists, `**bold**`, `*italic*`, `[label](href)`.
 */

export type Part = string | { em: string };

/** "says it, it gets *done.*" → ["says it, it gets ", { em: "done." }] */
export function emphasisParts(text: string): Part[] {
  const out: Part[] = [];
  const re = /\*([^*]+)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ em: m[1]! });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.length ? out : [""];
}

export function plainText(text: string): string {
  return text.replace(/\*\*?([^*]+)\*\*?/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

/** Links may point inside the site, to https pages, or open mail and phone. Never javascript: or data:. */
export const SAFE_HREF = /^(\/(?!\/)[^\s]*|#[A-Za-z0-9_-]*|https:\/\/[^\s]+|mailto:[^\s]+|tel:\+?[0-9 ]+)$/;

export function isSafeHref(href: string): boolean {
  return SAFE_HREF.test(href.trim());
}

export type Inline = { t: "text"; v: string } | { t: "strong"; v: string } | { t: "em"; v: string } | { t: "link"; v: string; href: string };
export type RichNode = { t: "p"; c: Inline[] } | { t: "h"; c: Inline[] } | { t: "ul"; items: Inline[][] };

function inlines(src: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m.index > last) out.push({ t: "text", v: src.slice(last, m.index) });
    if (m[1]) out.push({ t: "strong", v: m[1] });
    else if (m[2]) out.push({ t: "em", v: m[2] });
    else if (m[3] && m[4]) out.push(isSafeHref(m[4]) ? { t: "link", v: m[3], href: m[4] } : { t: "text", v: m[3] });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: "text", v: src.slice(last) });
  return out;
}

export function parseRichText(src: string): RichNode[] {
  const nodes: RichNode[] = [];
  for (const chunk of src.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
      nodes.push({ t: "ul", items: lines.map((l) => inlines(l.replace(/^\s*[-•]\s+/, ""))) });
    } else if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0]!)) {
      nodes.push({ t: "h", c: inlines(lines[0]!.replace(/^#{1,3}\s+/, "")) });
    } else {
      nodes.push({ t: "p", c: inlines(lines.join(" ")) });
    }
  }
  return nodes;
}
