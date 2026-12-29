import { describe, expect, it } from "vitest";
import { BLANK, builtWithSupabase } from "./demo-site.mjs";

const manifest = (csp) => JSON.stringify({ headers: [{ headers: [{ key: "X-Frame-Options", value: "DENY" }, ...(csp ? [{ key: "Content-Security-Policy", value: csp }] : [])] }] });

describe("browser tests never reach real services", () => {
  it("refuses a build connected to Supabase, or one it cannot read", () => {
    expect(builtWithSupabase(manifest("default-src 'self'; connect-src 'self' https://abc.supabase.co; img-src 'self' https://i.ytimg.com"))).toBe(true);
    expect(builtWithSupabase(manifest(null))).toBe(true);
    expect(builtWithSupabase(manifest("connect-src 'self'; img-src 'self' https://i.ytimg.com"))).toBe(false);
  });
  it("blanks the database, email and payment keys", () => {
    for (const key of ["DATABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_URL", "RESEND_API_KEY", "SMTP_PASS", "PAYSTACK_SECRET_KEY"]) expect(BLANK[key]).toBe("");
  });
});
