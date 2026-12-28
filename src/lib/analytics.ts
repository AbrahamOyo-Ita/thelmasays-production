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

export function platformOf(ua: string): "android" | "ios" | "desktop" {
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return "desktop";
}

type VercelQueue = (command: "event", payload: { name: string; data: Record<string, string | number> }) => void;

/**
 * Send one event. Client only; a no-op on the server and when analytics is not loaded (local runs, tests).
 * `window.va` is Vercel's own queue (D-075): what `@vercel/analytics` `track()` calls, without shipping the package.
 */
export async function track<E extends AnalyticsEvent>(event: E, props: AnalyticsEvents[E]): Promise<void> {
  if (typeof window === "undefined") return;
  (window as Window & { va?: VercelQueue }).va?.("event", { name: event, data: safeProps(props as Record<string, string | number>) });
}
