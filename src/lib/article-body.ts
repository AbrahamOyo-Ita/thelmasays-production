/**
 * D-045: article bodies are plain text with a small, safe subset of Markdown. They are parsed into blocks and
 * rendered as React elements, never as HTML strings, so an editor cannot inject markup or scripts.
 *
 *   ## Heading      ### Subheading     - bullet     1. numbered     > quote     blank line = new paragraph
 *   **bold**   *italic*   [link text](https://example.com or /internal-path)
 */
export type Inline = { t: "text"; v: string } | { t: "strong"; c: Inline[] } | { t: "em"; c: Inline[] } | { t: "link"; href: string; c: Inline[] };
export type Block =
  | { t: "h2" | "h3" | "p" | "quote"; c: Inline[] }
  | { t: "ul" | "ol"; items: Inline[][] };

const SAFE_HREF = /^(https:\/\/[^\s<>"']+|mailto:[^\s<>"']+|\/[a-z0-9\-/#?=&]*)$/i;

export function safeHref(href: string): string | null {
  const h = href.trim();
  return SAFE_HREF.test(h) ? h : null;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let i = 0;
  let text = "";
  const flush = () => {
    if (text) out.push({ t: "text", v: text });
    text = "";
  };
  while (i < src.length) {
    if (src.startsWith("**", i)) {
      const end = src.indexOf("**", i + 2);
      if (end > i + 2) {
        flush();
        out.push({ t: "strong", c: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if (src[i] === "*" && src[i + 1] !== " ") {
      const end = src.indexOf("*", i + 1);
      if (end > i + 1 && src[end - 1] !== " ") {
        flush();
        out.push({ t: "em", c: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (src[i] === "[") {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(src.slice(i));
      const href = m ? safeHref(m[2]!) : null;
      if (m && href) {
        flush();
        out.push({ t: "link", href, c: parseInline(m[1]!) });
        i += m[0].length;
        continue;
      }
    }
    text += src[i];
    i += 1;
  }
  flush();
  return out;
}

export function parseBody(body: string): Block[] {
  const blocks: Block[] = [];
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  let para: string[] = [];
  let list: { t: "ul" | "ol"; items: Inline[][] } | null = null;
  let quote: string[] = [];
  const endPara = () => {
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join(" ")) });
    para = [];
  };
  const endList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  const endQuote = () => {
    if (quote.length) blocks.push({ t: "quote", c: parseInline(quote.join(" ")) });
    quote = [];
  };
  const endAll = () => {
    endPara();
    endList();
    endQuote();
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      endAll();
      continue;
    }
    const h = /^(#{2,3})\s+(.+)$/.exec(line);
    if (h) {
      endAll();
      blocks.push({ t: h[1] === "##" ? "h2" : "h3", c: parseInline(h[2]!) });
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    const numbered = /^\d{1,3}[.)]\s+(.+)$/.exec(line);
    if (bullet || numbered) {
      const kind = bullet ? "ul" : "ol";
      endPara();
      endQuote();
      if (list && list.t !== kind) endList();
      list ??= { t: kind, items: [] };
      list.items.push(parseInline((bullet ?? numbered)![1]!));
      continue;
    }
    const q = /^>\s?(.*)$/.exec(line);
    if (q) {
      endPara();
      endList();
      quote.push(q[1]!);
      continue;
    }
    endList();
    endQuote();
    para.push(line);
  }
  endAll();
  return blocks;
}

export function plainText(body: string): string {
  return body
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*#>]/g, "")
    .replace(/^\s*(-|\d+[.)])\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** About 220 words a minute, never under 1. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 220));
}

export function wordCount(body: string): number {
  const t = plainText(body);
  return t ? t.split(" ").length : 0;
}

/** For meta descriptions: under 160 characters, cut at a word boundary. */
export function clip(text: string, max = 155): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : cut.length).replace(/[,.;:]$/, "")}…`;
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
