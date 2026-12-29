/** Pure auth rules for the admin (FND-ID-05, FND-ID-06). No I/O, so every branch is unit tested. */

export const ADMIN_IDLE_LIMIT_MS = 12 * 60 * 60 * 1000;
export const REAUTH_WINDOW_MS = 10 * 60 * 1000;

export const SIGN_IN = "/admin/sign-in";
export const MFA_CODE = "/admin/sign-in/code";
export const MFA_SETUP = "/admin/sign-in/two-step-setup";
export const NEW_PASSWORD = "/admin/sign-in/new-password";
export const NO_ACCESS = "/admin/sign-in/no-access";

/** Only same-site admin paths. Blocks //evil.com, /\evil.com, absolute URLs and the sign-in pages themselves. */
export function safeNext(next: string | null | undefined, fallback = "/admin"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/admin") || next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f]/.test(next)) return fallback;
  if (next.startsWith(SIGN_IN)) return fallback;
  try {
    const u = new URL(next, "https://x.invalid");
    if (u.origin !== "https://x.invalid") return fallback;
    // Re-check after dot segments are resolved: /admin/../account must not escape.
    if (!(u.pathname === "/admin" || u.pathname.startsWith("/admin/")) || u.pathname.startsWith(SIGN_IN)) return fallback;
    return u.pathname + u.search;
  } catch {
    return fallback;
  }
}

/** Where an email link may land: any safe admin page, plus the one sign-in page a password reset needs. */
export function emailLinkNext(next: string | null | undefined): string {
  return next === NEW_PASSWORD ? NEW_PASSWORD : safeNext(next);
}

export function withNext(path: string, next: string): string {
  const n = safeNext(next);
  return n === "/admin" ? path : `${path}?next=${encodeURIComponent(n)}`;
}

export type GateInput = {
  signedIn: boolean;
  isStaff: boolean;
  needsMfa: boolean;
  aal: "aal1" | "aal2";
  /** Supabase nextLevel === "aal2": the user has a verified authenticator. */
  hasVerifiedFactor: boolean;
  path: string;
};

export type GateResult = { kind: "allow" } | { kind: "redirect"; to: string; signOut?: boolean };

export function decideAdminAccess(g: GateInput): GateResult {
  if (!g.signedIn) return { kind: "redirect", to: withNext(SIGN_IN, g.path) };
  if (!g.isStaff) return { kind: "redirect", to: NO_ACCESS };
  if (g.aal === "aal2") return { kind: "allow" };
  // Anyone with an authenticator proves it each session, even when their role does not demand it.
  if (g.hasVerifiedFactor) return { kind: "redirect", to: withNext(MFA_CODE, g.path) };
  if (g.needsMfa) return { kind: "redirect", to: withNext(MFA_SETUP, g.path) };
  return { kind: "allow" };
}

export function isIdleExpired(lastActiveMs: number | null, nowMs: number): boolean {
  return lastActiveMs !== null && Number.isFinite(lastActiveMs) && nowMs - lastActiveMs > ADMIN_IDLE_LIMIT_MS;
}

/** Latest password or code check from the JWT amr claim ([{ method, timestamp }] in seconds). */
export function lastAuthenticatedAt(amr: unknown): number | null {
  if (!Array.isArray(amr)) return null;
  const times = amr
    .map((a) => (a && typeof a === "object" && "timestamp" in a ? Number((a as { timestamp: unknown }).timestamp) : NaN))
    .filter((t) => Number.isFinite(t) && t > 0);
  return times.length ? Math.max(...times) * 1000 : null;
}

/** FND-ID-06: sensitive actions need a password or code check within the last 10 minutes. */
export function isRecentAuth(authenticatedAtMs: number | null, nowMs: number): boolean {
  return authenticatedAtMs !== null && nowMs - authenticatedAtMs <= REAUTH_WINDOW_MS;
}

export const PASSWORD_MIN = 10;
