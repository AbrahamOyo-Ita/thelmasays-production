/**
 * One branded email for every message the platform sends (D-071). Table layout and inline styles, because email
 * clients ignore stylesheets; every value is HTML-escaped. A plain-text part is always sent alongside.
 * Colours are the design tokens (white, porcelain, burgundy-700/900, pink-100, grey-950/700/500).
 */

export type EmailContent = {
  /** Shown by inboxes after the subject. One short sentence. */
  preheader?: string;
  heading: string;
  paragraphs: string[];
  /** Label and value pairs, such as the reference and the date. */
  facts?: [string, string][];
  cta?: { label: string; href: string };
  /** A quieter text link under the button, such as the account invitation. */
  secondary?: { lead: string; label: string; href: string };
  /** Small print under the button: why they got this, what to do if it was not them. */
  footnote?: string;
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Only http(s) links reach an href. */
const safeHref = (href: string) => (/^https?:\/\//i.test(href) ? esc(href) : "#");

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

export function renderEmailHtml(c: EmailContent): string {
  const p = c.paragraphs
    .map((t) => `<p style="margin:0 0 16px;font:16px/1.6 ${FONT};color:#3A3A3F;">${esc(t)}</p>`)
    .join("");
  const facts = c.facts?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border-collapse:collapse;background:#FAF8F9;border-radius:12px;">${c.facts
        .map(
          ([k, v]) =>
            `<tr><td style="padding:12px 16px;font:14px/1.4 ${FONT};color:#6E6E75;width:40%;">${esc(k)}</td><td style="padding:12px 16px;font:600 15px/1.4 ${FONT};color:#111113;">${esc(v)}</td></tr>`,
        )
        .join("")}</table>`
    : "";
  const cta = c.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="border-radius:999px;background:#6D1A33;"><a href="${safeHref(c.cta.href)}" style="display:inline-block;padding:14px 28px;font:600 16px/1 ${FONT};color:#FFFFFF;text-decoration:none;border-radius:999px;">${esc(c.cta.label)}</a></td></tr></table>`
    : "";
  const secondary = c.secondary
    ? `<p style="margin:0 0 20px;font:15px/1.6 ${FONT};color:#3A3A3F;">${esc(c.secondary.lead)} <a href="${safeHref(c.secondary.href)}" style="color:#6D1A33;font-weight:600;">${esc(c.secondary.label)}</a></p>`
    : "";
  const foot = c.footnote ? `<p style="margin:0;font:13px/1.6 ${FONT};color:#6E6E75;">${esc(c.footnote)}</p>` : "";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.heading)}</title></head>
<body style="margin:0;padding:0;background:#FAF8F9;">
${c.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(c.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF8F9;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 8px 20px;font:600 22px/1 ${FONT};color:#6D1A33;letter-spacing:-0.02em;">Thelma<span style="font-family:Georgia,serif;font-style:italic;font-weight:400;color:#E05A8A;">Says</span></td></tr>
<tr><td style="background:#FFFFFF;border-radius:24px;padding:36px 32px;">
<h1 style="margin:0 0 20px;font:600 26px/1.2 ${FONT};color:#111113;letter-spacing:-0.02em;">${esc(c.heading)}</h1>
${p}${facts}${cta}${secondary}${foot}
</td></tr>
<tr><td style="padding:20px 8px 0;font:12px/1.6 ${FONT};color:#6E6E75;">ThelmaSays, Calabar, Nigeria</td></tr>
</table></td></tr></table></body></html>`;
}

export function renderEmailText(c: EmailContent): string {
  const lines = [c.heading, "", ...c.paragraphs.flatMap((t) => [t, ""])];
  if (c.facts?.length) lines.push(...c.facts.map(([k, v]) => `${k}: ${v}`), "");
  if (c.cta) lines.push(`${c.cta.label}: ${c.cta.href}`, "");
  if (c.secondary) lines.push(`${c.secondary.lead} ${c.secondary.label}: ${c.secondary.href}`, "");
  if (c.footnote) lines.push(c.footnote, "");
  lines.push("ThelmaSays, Calabar, Nigeria");
  return lines.join("\n");
}

/**
 * Brands an older plain-text message: paragraphs from blank lines, and a lone `Label: https://...` line becomes the
 * button. Used when a sender passes only `text`, so every email looks the same.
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
