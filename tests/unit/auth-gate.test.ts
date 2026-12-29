import { describe, expect, it } from "vitest";
import { decideAdminAccess, emailLinkNext, isIdleExpired, isRecentAuth, lastAuthenticatedAt, safeNext, type GateInput } from "@/lib/auth/gate";

const base: GateInput = { signedIn: true, isStaff: true, needsMfa: false, aal: "aal1", hasVerifiedFactor: false, path: "/admin/enquiries" };

describe("decideAdminAccess (FND-ID-05)", () => {
  it("sends signed-out visitors to sign in and keeps where they were going", () =>
    expect(decideAdminAccess({ ...base, signedIn: false })).toEqual({ kind: "redirect", to: "/admin/sign-in?next=%2Fadmin%2Fenquiries" }));
  it("turns away signed-in customers", () => expect(decideAdminAccess({ ...base, isStaff: false })).toEqual({ kind: "redirect", to: "/admin/sign-in/no-access" }));
  it("lets staff without MFA duties in", () => expect(decideAdminAccess(base)).toEqual({ kind: "allow" }));
  it("makes privileged staff without an authenticator set one up", () =>
    expect(decideAdminAccess({ ...base, needsMfa: true })).toEqual({ kind: "redirect", to: "/admin/sign-in/two-step-setup?next=%2Fadmin%2Fenquiries" }));
  it("asks for the code when an authenticator exists", () =>
    expect(decideAdminAccess({ ...base, needsMfa: true, hasVerifiedFactor: true })).toEqual({ kind: "redirect", to: "/admin/sign-in/code?next=%2Fadmin%2Fenquiries" }));
  it("asks optional users for their code too once they enrolled", () =>
    expect(decideAdminAccess({ ...base, hasVerifiedFactor: true }).kind).toBe("redirect"));
  it("allows aal2 sessions", () => expect(decideAdminAccess({ ...base, needsMfa: true, hasVerifiedFactor: true, aal: "aal2" })).toEqual({ kind: "allow" }));
  it("a role granted mid-session forces enrolment on the next request", () => {
    expect(decideAdminAccess(base).kind).toBe("allow");
    expect(decideAdminAccess({ ...base, needsMfa: true }).kind).toBe("redirect");
  });
});

describe("safeNext", () => {
  it.each([
    ["/admin/enquiries?view=won", "/admin/enquiries?view=won"],
    ["/admin", "/admin"],
    ["//evil.com/admin", "/admin"],
    ["/\\evil.com", "/admin"],
    ["https://evil.com/admin", "/admin"],
    ["/account", "/admin"],
    ["/admin/sign-in/code", "/admin"],
    ["/admin/../account", "/admin"],
    ["/admin/./sign-in/../sign-in/code", "/admin"],
    ["/administrator", "/admin"],
    [null, "/admin"],
  ])("%s → %s", (input, out) => expect(safeNext(input as string | null)).toBe(out));
});

describe("emailLinkNext", () => {
  it("lets a password reset reach the new password page", () => expect(emailLinkNext("/admin/sign-in/new-password")).toBe("/admin/sign-in/new-password"));
  it.each(["/admin/sign-in/code", "/admin/sign-in/new-password/../code", "https://evil.com/admin/sign-in/new-password", "//evil.com", null])("%s → /admin", (n) =>
    expect(emailLinkNext(n)).toBe("/admin"));
});

describe("sessions (FND-ID-06)", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  it("idle limit is 12 hours", () => {
    expect(isIdleExpired(now - 12 * 3600_000, now)).toBe(false);
    expect(isIdleExpired(now - 12 * 3600_000 - 1, now)).toBe(true);
    expect(isIdleExpired(null, now)).toBe(false);
  });
  it("re-auth window is 10 minutes: 10:00 passes, 10:01 fails", () => {
    expect(isRecentAuth(now - 10 * 60_000, now)).toBe(true);
    expect(isRecentAuth(now - (10 * 60_000 + 1000), now)).toBe(false);
    expect(isRecentAuth(null, now)).toBe(false);
  });
  it("reads the latest password or TOTP time from amr", () => {
    expect(lastAuthenticatedAt([{ method: "password", timestamp: 100 }, { method: "totp", timestamp: 160 }])).toBe(160_000);
    expect(lastAuthenticatedAt("nope")).toBeNull();
  });
});
