/**
 * PRD section 22: website analytics. Cookieless (Vercel Web Analytics), journey only, never business numbers.
 * Events follow `object_action`; properties are short codes and slugs, never names, emails, phones or free text.
 * The types below are the whole taxonomy, and `safeProps` drops any value that is not a short code at run time.
 */

export type Unit =
  | "crystal_clean"
  | "speaking"
  | "compere"
  | "coaching"
  | "productions"
  | "training"
  | "recruitment"
  | "herhaven"
  | "events"
  | "newsletter"
  | "site";

export type FormId =
  | "cleaning_request"
  | "speaking_request"
  | "compere_request"
  | "production_brief"
  | "coaching_booking"
  | "training_registration"
  | "herhaven_application"
  | "employer_request"
  | "job_application"
  | "ticket_order"
  | "vendor_application"
  | "newsletter";

export type AnalyticsEvents = {
  cta_clicked: { unit: Unit; cta_id: string; page: string };
  form_started: { form_id: FormId; unit: Unit };
  form_step_completed: { form_id: FormId; step: number };
  form_submitted: { form_id: FormId; unit: Unit };
  checkout_started: { unit: Unit; channel: "card" | "transfer" };
  checkout_returned: { unit: Unit; outcome_claimed: "success" | "cancelled" | "unknown" };
  job_viewed: { vacancy_slug: string };
  application_submitted: { vacancy_slug: string };
  newsletter_confirmed: { source: string };
  pwa_installed: { platform: "android" | "ios" | "desktop" };
  push_enabled: { platform: "android" | "ios" | "desktop" };
};
export type AnalyticsEvent = keyof AnalyticsEvents;

/** A short code: lowercase letters, digits, `_ - /` and dots, at most 80 characters. Anything else is dropped. */
const CODE = /^[a-z0-9_./-]{0,80}$/;

export function safeProps(props: Record<string, string | number>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "string" && CODE.test(v)) out[k] = v;
  }
  return out;
}

/** Which business a public path belongs to, for CTA clicks. */
export function unitForPath(path: string): Unit {
  const p = path.split(/[?#]/)[0] ?? "";
  if (p.startsWith("/services/crystal-clean")) return "crystal_clean";
  if (p.startsWith("/services/coaching")) return "coaching";
  if (p.startsWith("/services/training")) return "training";
  if (p.startsWith("/work-with-thelma/speaking")) return "speaking";
  if (p.startsWith("/work-with-thelma/compere")) return "compere";
  if (p.startsWith("/work-with-thelma/productions")) return "productions";
  if (p.startsWith("/jobs")) return "recruitment";
  if (p.startsWith("/herhaven/conference") || p.startsWith("/events")) return "events";
  if (p.startsWith("/herhaven")) return "herhaven";
  if (p.startsWith("/newsletter")) return "newsletter";
  return "site";
}

/** A CTA id from its link: the path without query, as a code (`/services/crystal-clean/request`). */
export function ctaIdForHref(href: string): string {
  try {
    const u = new URL(href, "https://x.invalid");
    return u.hostname === "x.invalid" ? u.pathname.toLowerCase() : "external";
  } catch {
    return "unknown";
  }
}

export function platformOf(ua: string): "android" | "ios" | "desktop" {
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return "desktop";
}

/** Send one event. Client only; a no-op on the server and when analytics is not loaded (local runs, tests). */
export async function track<E extends AnalyticsEvent>(event: E, props: AnalyticsEvents[E]): Promise<void> {
  if (typeof window === "undefined") return;
  const { track: send } = await import("@vercel/analytics");
  send(event, safeProps(props as Record<string, string | number>));
}
