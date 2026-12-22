/** Pure rules for the customer account area (FND-ID-01). No I/O, unit tested. */

export const ACCOUNT = "/account";
export const ACCOUNT_SIGN_IN = "/account/sign-in";
/** Reachable without a session. */
export const ACCOUNT_OPEN = ["/account/sign-in", "/account/sign-up", "/account/forgot", "/account/auth", "/account/check-email"];

export function isAccountOpen(path: string): boolean {
  return ACCOUNT_OPEN.some((p) => path === p || path.startsWith(`${p}/`));
}

/** Only same-site /account paths, never the open screens; blocks //host, backslashes and dot-segment escapes. */
export function safeAccountNext(next: string | null | undefined): string {
  if (!next || typeof next !== "string" || !next.startsWith(ACCOUNT) || next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f]/.test(next)) return ACCOUNT;
  try {
    const u = new URL(next, "https://x.invalid");
    if (u.origin !== "https://x.invalid") return ACCOUNT;
    if (!(u.pathname === ACCOUNT || u.pathname.startsWith(`${ACCOUNT}/`)) || isAccountOpen(u.pathname)) return ACCOUNT;
    return u.pathname + u.search;
  } catch {
    return ACCOUNT;
  }
}

export function accountSignInFor(next: string): string {
  const n = safeAccountNext(next);
  return n === ACCOUNT ? ACCOUNT_SIGN_IN : `${ACCOUNT_SIGN_IN}?next=${encodeURIComponent(n)}`;
}
