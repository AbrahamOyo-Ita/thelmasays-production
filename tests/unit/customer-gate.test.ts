import { describe, expect, it } from "vitest";
import { accountSignInFor, isAccountOpen, safeAccountNext } from "@/lib/auth/customer-gate";

describe("customer account gate (FND-ID-01)", () => {
  it("keeps next inside /account", () => {
    expect(safeAccountNext("/account/notifications")).toBe("/account/notifications");
    expect(safeAccountNext("/account?pay=settled")).toBe("/account?pay=settled");
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com/account", "/admin", "/account/../admin", "/accountx", "/account/sign-in", null, ""]) {
      expect(safeAccountNext(bad)).toBe("/account");
    }
  });
  it("only the sign-in screens are open", () => {
    expect(isAccountOpen("/account/sign-up")).toBe(true);
    expect(isAccountOpen("/account/auth/confirm")).toBe(true);
    expect(isAccountOpen("/account")).toBe(false);
    expect(isAccountOpen("/account/notifications")).toBe(false);
    expect(isAccountOpen("/account/sign-upx")).toBe(false);
  });
  it("sends people back where they were going", () => {
    expect(accountSignInFor("/account")).toBe("/account/sign-in");
    expect(accountSignInFor("/account/notifications")).toBe("/account/sign-in?next=%2Faccount%2Fnotifications");
  });
});
