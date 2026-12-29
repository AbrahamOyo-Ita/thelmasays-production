import type { ErrorEvent, Log } from "@sentry/nextjs";
import { scrub } from "@/lib/error-scrub";

/**
 * PRD section 22: errors with PII scrubbing on (D-076). The Sentry SDK gathers far more than an error message, so
 * everything it sends passes through here first. Private links carry their token in the URL (`/t/<token>`, `?t=`), so
 * URLs are treated as personal data too.
 */

/** Sentry's own identifiers: scrubbing them would break releases, traces and grouping. */
const KEEP = /^sentry\.(release|environment|sdk|trace|span|segment\.id|origin|op|source|sample|dist|status)/;
/** Never useful for debugging here, always personal or secret. */
const DROP = /^(user\.|client\.|enduser\.|http\.(request|response)\.(header|body)|http\.(query|user_agent|client_ip)|url\.(query|fragment)|user_agent|db\.query\.parameter)/;

/** SQL arrives with its values already replaced. URL rules would garble it, so only quoted text and emails go. */
const SQL = /^db\.(query\.text|query\.summary|statement)$/;
const cleanSql = (sql: string) => sql.replace(/'[^']*'/g, "?").replace(/\S+@\S+/g, "[email]").slice(0, 2_000);

export function cleanAttributes<T extends Record<string, unknown>>(attributes: T): T {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (DROP.test(key)) continue;
    if (KEEP.test(key) || typeof value === "number" || typeof value === "boolean") out[key] = value;
    else if (typeof value === "string") out[key] = SQL.test(key) ? cleanSql(value) : scrub(value);
    else if (Array.isArray(value)) out[key] = value.map((v) => (typeof v === "string" ? scrub(v) : v)).filter((v) => typeof v !== "object");
    // Objects are dropped: they can hold anything.
  }
  return out as T;
}

/** Errors: keeps the type, scrubbed message, stack and our own tags. Drops the visitor, request, breadcrumbs and local variables. */
export function cleanEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  delete event.server_name;
  delete event.breadcrumbs;
  if (event.request) event.request = event.request.method ? { method: event.request.method } : {};
  if (event.message) event.message = scrub(event.message);
  if (event.logentry) event.logentry = { message: scrub(event.logentry.message ?? "") };
  if (event.transaction) event.transaction = scrub(event.transaction);
  // The raw path can hold a private token. `router_path` (the pattern) says which page it was.
  if (event.contexts?.nextjs) delete event.contexts.nextjs.request_path;
  for (const e of event.exception?.values ?? []) {
    if (e.value) e.value = scrub(e.value);
    if (e.mechanism) delete e.mechanism.data;
    for (const frame of e.stacktrace?.frames ?? []) delete frame.vars;
  }
  return event;
}

export function cleanSpan<T extends { name: string; attributes?: Record<string, unknown> }>(span: T): T {
  const isSql = Object.keys(span.attributes ?? {}).some((key) => SQL.test(key));
  span.name = isSql ? cleanSql(span.name) : scrub(span.name);
  if (span.attributes) span.attributes = cleanAttributes(span.attributes);
  return span;
}

export function cleanLog(log: Log): Log {
  return { ...log, message: scrub(String(log.message)), ...(log.attributes ? { attributes: cleanAttributes(log.attributes) } : {}) };
}
