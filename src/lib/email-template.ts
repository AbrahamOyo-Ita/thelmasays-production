/**
 * One branded email for every message the platform sends (D-072, D-077). Table layout and inline styles, because email
 * clients ignore stylesheets; every value is HTML-escaped; a plain-text part is always built from the same content.
 * Colours are the design tokens only. Fonts: Instrument Serif and Geist where the client loads web fonts (Apple Mail,
 * iOS), Georgia and Helvetica everywhere else.
 *
 * No imports, so `scripts/setup-supabase-auth.mjs` can load this file directly for the sign-in emails.
 */

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";

/** Ticket colourways, chosen per event in Admin, Events (D-077). */
export type TicketStyle = "signature" | "blush" | "midnight" | "porcelain";
export const TICKET_STYLES: readonly TicketStyle[] = ["signature", "blush", "midnight", "porcelain"];

export type TicketCard = {
  style: TicketStyle;
  /** Who is hosting: "HerHaven", "ThelmaSays Productions". */
  host: string;
  event: string;
  /** The event's own theme line, such as "Rise and own your story". */
  theme?: string;
  day: string;
  month: string;
  weekdayTime: string;
  venue?: string;
  attendee: string;
  ticketType: string;
  reference: string;
  qrSrc: string;
  href: string;
};

export type EmailContent = {
  /** Shown by inboxes after the subject. One short sentence. */
  preheader?: string;
  /** The business sending it, shown beside the wordmark: "Crystal Clean". */
  unit?: string;
  /** A dot and a label above the heading, such as Confirmed or Action needed. */
  status?: { tone: Tone; label: string };
  heading: string;
  paragraphs: string[];
  /** Label and value pairs, such as the reference and the date. */
  facts?: [string, string][];
  /** Quote and receipt lines. Totals print under the lines; the last total is bold. */
  items?: { lines: { label: string; detail?: string; amount: string }[]; totals: [string, string][] };
  /** A highlighted line that must not be missed: a deadline, a hold, a reason. */
  notice?: { tone: "info" | "warning" | "danger" | "success"; text: string };
  tickets?: TicketCard[];
  /** A numbered list of what happens next. Only for real sequences. */
  steps?: { title: string; items: string[] };
  /** Grouped lines, such as the morning digest. */
  groups?: { title: string; items: string[] }[];
  cta?: { label: string; href: string };
  /** A quieter text link under the button, such as the account invitation. */
  secondary?: { lead: string; label: string; href: string };
  /** Small print under the button: what to do if it was not them. */
  footnote?: string;
  /** Footer line: why they got this email. */
  reason?: string;
  /** Newsletter only: one-tap unsubscribe link in the footer. */
  unsubscribe?: string;
};

export type RenderOptions = {
  /** Supabase templates: hrefs are template tags such as `{{ .RedirectTo }}`, written by us, never by a visitor. */
  trustedHrefs?: boolean;
  /** Site address for the footer link. */
  siteUrl?: string;
  /** The business inbox for the footer (D-078). */
  contactEmail?: string;
};

const C = {
  white: "#FFFFFF", porcelain: "#FAF8F9", grey200: "#E6E6EA", grey300: "#C9C9CF", grey500: "#6E6E75", grey700: "#3A3A3F", grey950: "#111113",
  pink100: "#FBE3EB", pink300: "#F2A7C0", pink500: "#E05A8A", burgundy700: "#6D1A33", burgundy900: "#3F0B1C",
};
const TONE: Record<Tone, { ink: string; bg: string }> = {
  success: { ink: "#1F7A4D", bg: "#E9F5EE" }, warning: { ink: "#8A5300", bg: "#FDF3E3" }, danger: { ink: "#B42318", bg: "#FDECEB" },
  info: { ink: "#2F5D8A", bg: "#EAF1F8" }, neutral: { ink: "#5E5A63", bg: "#F2F1F3" },
};
/** Each colourway: field, text on it, quieter text, accent, outline. Text pairs meet 4.5:1. */
export const TICKET_STYLE_COLOURS: Record<TicketStyle, { bg: string; ink: string; soft: string; accent: string; edge: string }> = {
  signature: { bg: C.burgundy900, ink: C.white, soft: C.pink100, accent: C.pink300, edge: C.burgundy900 },
  blush: { bg: C.pink100, ink: C.burgundy900, soft: C.burgundy700, accent: C.burgundy700, edge: C.pink300 },
  midnight: { bg: C.grey950, ink: C.white, soft: C.grey300, accent: C.pink300, edge: C.grey950 },
  porcelain: { bg: C.porcelain, ink: C.grey950, soft: C.grey700, accent: C.burgundy700, edge: C.grey200 },
};

const SERIF = "'Instrument Serif', Georgia, 'Times New Roman', serif";
const SANS = "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Only http(s) links reach an href, unless the template is ours (Supabase tags). */
const hrefFor = (href: string, o: RenderOptions) => (o.trustedHrefs ? href : /^https?:\/\//i.test(href) ? esc(href) : "#");

const td = (style: string, html: string) => `<td style="${style}">${html}</td>`;
const table = (style: string, rows: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${style}">${rows}</table>`;
const pillButton = (label: string, href: string, o: RenderOptions, center = false) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"${center ? ' align="center"' : ""} style="margin:${center ? "0 auto" : "4px 0 24px"};"><tr><td style="border-radius:999px;background:${C.burgundy700};">` +
  `<a href="${hrefFor(href, o)}" style="display:inline-block;padding:15px 30px;font:600 16px/1 ${SANS};color:${C.white};text-decoration:none;border-radius:999px;">${esc(label)}</a></td></tr></table>`;

function statusPill(s: NonNullable<EmailContent["status"]>): string {
  const t = TONE[s.tone];
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;"><tr><td style="background:${t.bg};border-radius:999px;padding:7px 14px 7px 12px;font:600 13px/1 ${SANS};color:${t.ink};">` +
    `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${t.ink};margin-right:8px;vertical-align:1px;"></span>${esc(s.label)}</td></tr></table>`;
}

function factsTable(rows: [string, string][]): string {
  const line = (i: number) => (i ? `border-top:1px solid ${C.grey200};` : "");
  return table(`margin:4px 0 24px;background:${C.porcelain};border-radius:16px;`, rows.map(([k, v], i) =>
    `<tr>${td(`padding:13px 18px;${line(i)}font:14px/1.4 ${SANS};color:${C.grey500};width:38%;vertical-align:top;`, esc(k))}` +
    `${td(`padding:13px 18px;${line(i)}font:600 15px/1.4 ${SANS};color:${C.grey950};vertical-align:top;`, esc(v))}</tr>`).join(""));
}

function itemsTable(it: NonNullable<EmailContent["items"]>): string {
  const lines = it.lines.map((l) => `<tr>${td(`padding:12px 0;border-bottom:1px solid ${C.grey200};font:15px/1.45 ${SANS};color:${C.grey950};vertical-align:top;`,
    `${esc(l.label)}${l.detail ? `<br><span style="font-size:13px;color:${C.grey500};">${esc(l.detail)}</span>` : ""}`)}` +
    `${td(`padding:12px 0 12px 16px;border-bottom:1px solid ${C.grey200};font:15px/1.45 ${SANS};color:${C.grey950};text-align:right;white-space:nowrap;vertical-align:top;`, esc(l.amount))}</tr>`).join("");
  const totals = it.totals.map(([k, v], i) => {
    const last = i === it.totals.length - 1;
    const f = last ? `700 17px/1.4 ${SANS}` : `15px/1.4 ${SANS}`;
    const ink = last ? C.burgundy900 : C.grey700;
    const pad = i ? 6 : 14;
    return `<tr>${td(`padding:${pad}px 0 0;font:${f};color:${ink};`, esc(k))}${td(`padding:${pad}px 0 0 16px;font:${f};color:${ink};text-align:right;white-space:nowrap;`, esc(v))}</tr>`;
  }).join("");
  return table("margin:4px 0 26px;", lines + totals);
}

function noticeBox(n: NonNullable<EmailContent["notice"]>): string {
  const t = TONE[n.tone];
  return table(`margin:4px 0 24px;background:${t.bg};border-radius:14px;`, `<tr>${td(`padding:14px 18px;font:600 15px/1.5 ${SANS};color:${t.ink};`, esc(n.text))}</tr>`);
}

function stepsList(s: NonNullable<EmailContent["steps"]>): string {
  const rows = s.items.map((x, i) => `<tr>${td("width:38px;padding:0 0 12px;vertical-align:top;",
    `<div style="width:26px;height:26px;border-radius:50%;background:${C.pink100};color:${C.burgundy900};font:700 13px/26px ${SANS};text-align:center;">${i + 1}</div>`)}` +
    `${td(`padding:3px 0 12px;font:15px/1.5 ${SANS};color:${C.grey700};vertical-align:top;`, esc(x))}</tr>`).join("");
  return `<p style="margin:8px 0 12px;font:600 15px/1.4 ${SANS};color:${C.grey950};">${esc(s.title)}</p>${table("margin:0 0 16px;", rows)}`;
}

function groupLists(g: NonNullable<EmailContent["groups"]>): string {
  return g.map((x) => `<p style="margin:8px 0 8px;font:600 14px/1.4 ${SANS};color:${C.burgundy700};">${esc(x.title)}</p>` +
    table(`margin:0 0 18px;background:${C.porcelain};border-radius:14px;`, x.items.map((i, n) =>
      `<tr>${td(`padding:11px 16px;${n ? `border-top:1px solid ${C.grey200};` : ""}font:15px/1.45 ${SANS};color:${C.grey950};`, esc(i))}</tr>`).join(""))).join("");
}

/** A ticket that reads like a printed one: the event on a colour field, a perforation, then the code and the holder. */
export function ticketHtml(t: TicketCard, o: RenderOptions = {}): string {
  const s = TICKET_STYLE_COLOURS[t.style] ?? TICKET_STYLE_COLOURS.signature;
  const top =
    table("", `<tr>${td(`font:600 13px/1.3 ${SANS};color:${s.soft};`, esc(t.host))}` +
      `${td("text-align:right;", `<span style="display:inline-block;border:1px solid ${s.accent};border-radius:999px;padding:5px 11px;font:600 12px/1 ${SANS};color:${s.ink};">${esc(t.ticketType)}</span>`)}</tr>`) +
    `<h2 style="margin:16px 0 0;font:400 34px/1.04 ${SERIF};color:${s.ink};letter-spacing:-0.01em;">${esc(t.event)}</h2>` +
    (t.theme ? `<p style="margin:8px 0 0;font:italic 400 19px/1.3 ${SERIF};color:${s.accent};">${esc(t.theme)}</p>` : "") +
    table("margin:22px 0 0;", `<tr>${td("width:76px;vertical-align:top;",
      `<div style="border:1px solid ${s.accent};border-radius:14px;width:64px;text-align:center;padding:9px 0 10px;">` +
      `<div style="font:400 32px/1 ${SERIF};color:${s.ink};">${esc(t.day)}</div><div style="font:600 12px/1 ${SANS};color:${s.soft};margin-top:5px;">${esc(t.month)}</div></div>`)}` +
      `${td(`vertical-align:middle;padding-left:10px;font:15px/1.5 ${SANS};color:${s.ink};`,
        `<strong style="font-weight:600;">${esc(t.weekdayTime)}</strong>${t.venue ? `<br><span style="color:${s.soft};">${esc(t.venue)}</span>` : ""}`)}</tr>`);
  const stub =
    `<img src="${hrefFor(t.qrSrc, o)}" width="184" height="184" alt="QR code for ${esc(t.attendee)}'s ticket" style="display:block;margin:0 auto;width:184px;height:184px;border:0;">` +
    `<p style="margin:16px 0 2px;font:600 18px/1.3 ${SANS};color:${C.grey950};text-align:center;">${esc(t.attendee)}</p>` +
    `<p style="margin:0 0 18px;font:14px/1.4 ${SANS};color:${C.grey500};text-align:center;">Order ${esc(t.reference)}</p>` +
    pillButton("Open my ticket", t.href, o, true);
  return table(`margin:6px 0 22px;border:1px solid ${s.edge};border-radius:24px;background:${C.white};`,
    `<tr>${td(`background:${s.bg};padding:26px 26px 26px;border-radius:23px 23px 0 0;`, top)}</tr>` +
    `<tr>${td(`padding:0;border-top:2px dashed ${C.grey300};font-size:0;line-height:0;`, "&nbsp;")}</tr>` +
    `<tr>${td(`padding:26px 26px 28px;background:${C.white};border-radius:0 0 23px 23px;`, stub)}</tr>`);
}

export function renderEmailHtml(c: EmailContent, o: RenderOptions = {}): string {
  const site = (o.siteUrl ?? "https://thelmasays.com").replace(/\/$/, "");
  const body = [
    c.status ? statusPill(c.status) : "",
    `<h1 style="margin:0 0 18px;font:400 34px/1.08 ${SERIF};color:${C.grey950};letter-spacing:-0.01em;">${esc(c.heading)}</h1>`,
    c.paragraphs.map((t) => `<p style="margin:0 0 16px;font:16px/1.65 ${SANS};color:${C.grey700};">${esc(t)}</p>`).join(""),
    c.notice ? noticeBox(c.notice) : "",
    c.tickets?.map((t) => ticketHtml(t, o)).join("") ?? "",
    c.items ? itemsTable(c.items) : "",
    c.facts?.length ? factsTable(c.facts) : "",
    c.groups?.length ? groupLists(c.groups) : "",
    c.steps?.items.length ? stepsList(c.steps) : "",
    c.cta ? pillButton(c.cta.label, c.cta.href, o) : "",
    c.secondary ? `<p style="margin:0 0 20px;font:15px/1.6 ${SANS};color:${C.grey700};">${esc(c.secondary.lead)} <a href="${hrefFor(c.secondary.href, o)}" style="color:${C.burgundy700};font-weight:600;text-decoration:underline;">${esc(c.secondary.label)}</a></p>` : "",
    c.footnote ? `<p style="margin:8px 0 0;padding-top:18px;border-top:1px solid ${C.grey200};font:13px/1.6 ${SANS};color:${C.grey500};">${esc(c.footnote)}</p>` : "",
  ].join("");
  const footer = [
    `<p style="margin:0 0 6px;font:400 20px/1 ${SERIF};color:${C.burgundy700};">Thelma<span style="font-style:italic;color:${C.pink500};">Says</span></p>`,
    `<p style="margin:0 0 10px;font:13px/1.6 ${SANS};color:${C.grey500};">Calabar, Nigeria<br><a href="${esc(site)}" style="color:${C.grey500};text-decoration:underline;">${esc(site.replace(/^https?:\/\//, ""))}</a>` +
      (o.contactEmail ? `<br><a href="mailto:${esc(o.contactEmail)}" style="color:${C.grey500};text-decoration:underline;">${esc(o.contactEmail)}</a>` : "") + `</p>`,
    c.reason ? `<p style="margin:0 0 6px;font:12px/1.6 ${SANS};color:${C.grey500};">${esc(c.reason)}</p>` : "",
    c.unsubscribe ? `<p style="margin:0;font:12px/1.6 ${SANS};color:${C.grey500};"><a href="${hrefFor(c.unsubscribe, o)}" style="color:${C.grey500};text-decoration:underline;">Unsubscribe</a> with one tap, any time.</p>` : "",
  ].join("");
  const header = table("", `<tr>${td("vertical-align:middle;", `<span style="font:400 26px/1 ${SERIF};color:${C.burgundy700};">Thelma<span style="font-style:italic;color:${C.pink500};">Says</span></span>`)}` +
    (c.unit ? td(`vertical-align:middle;text-align:right;font:600 13px/1.3 ${SANS};color:${C.burgundy700};`, esc(c.unit)) : "") + "</tr>");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(c.heading)}</title>` +
    `<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700&amp;family=Instrument+Serif:ital@0;1&amp;display=swap" rel="stylesheet">` +
    `<style>@media (max-width:620px){.card{padding:30px 22px!important}.wrap{padding:20px 10px!important}}</style></head>` +
    `<body style="margin:0;padding:0;background:${C.porcelain};-webkit-text-size-adjust:100%;">` +
    (c.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(c.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>` : "") +
    table(`background:${C.porcelain};`, `<tr><td align="center" class="wrap" style="padding:32px 16px;">` +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border-collapse:separate;">` +
      `<tr>${td("padding:0 6px 18px;", header)}</tr>` +
      `<tr><td class="card" style="background:${C.white};border-radius:28px;padding:40px 36px;">${body}</td></tr>` +
      `<tr>${td("padding:24px 8px 0;", footer)}</tr>` +
      `</table></td></tr>`) +
    `</body></html>`;
}

export function renderEmailText(c: EmailContent): string {
  const lines: string[] = [];
  if (c.status) lines.push(`[${c.status.label}]`, "");
  lines.push(c.heading, "", ...c.paragraphs.flatMap((t) => [t, ""]));
  if (c.notice) lines.push(c.notice.text, "");
  for (const t of c.tickets ?? []) {
    lines.push(`${t.event}${t.theme ? `: ${t.theme}` : ""}`, `${t.weekdayTime}, ${t.day} ${t.month}${t.venue ? `, ${t.venue}` : ""}`,
      `${t.attendee}, ${t.ticketType}, order ${t.reference}`, `Open my ticket: ${t.href}`, "");
  }
  if (c.items) {
    lines.push(...c.items.lines.map((l) => `${l.label}${l.detail ? ` (${l.detail})` : ""}: ${l.amount}`));
    lines.push(...c.items.totals.map(([k, v]) => `${k}: ${v}`), "");
  }
  if (c.facts?.length) lines.push(...c.facts.map(([k, v]) => `${k}: ${v}`), "");
  for (const g of c.groups ?? []) lines.push(g.title, ...g.items.map((i) => `- ${i}`), "");
  if (c.steps?.items.length) lines.push(c.steps.title, ...c.steps.items.map((s, i) => `${i + 1}. ${s}`), "");
  if (c.cta) lines.push(`${c.cta.label}: ${c.cta.href}`, "");
  if (c.secondary) lines.push(`${c.secondary.lead} ${c.secondary.label}: ${c.secondary.href}`, "");
  if (c.footnote) lines.push(c.footnote, "");
  lines.push("ThelmaSays, Calabar, Nigeria");
  if (c.reason) lines.push(c.reason);
  if (c.unsubscribe) lines.push(`Unsubscribe: ${c.unsubscribe}`);
  return lines.join("\n");
}

/**
 * Brands a plain-text message: paragraphs from blank lines, and a lone `Label: https://...` line becomes the button.
 * Kept for any sender that passes only `text`, so every email looks the same.
 */
export function brandPlainText(subject: string, text: string): string {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  let cta: EmailContent["cta"];
  const paragraphs: string[] = [];
  for (const b of blocks) {
    const m = b.match(/^(.{2,60}?):\s*(https?:\/\/\S+)$/);
    if (m && !cta) cta = { label: m[1]!, href: m[2]! };
    else paragraphs.push(b.replace(/\n/g, " "));
  }
  return renderEmailHtml({ heading: subject, paragraphs, cta });
}
