import { describe, expect, it } from "vitest";
import { ctaIdForHref, platformOf, safeProps, unitForPath } from "@/lib/analytics";

describe("analytics (PRD section 22)", () => {
  it("keeps short codes and numbers, drops anything that could be personal data", () => {
    expect(safeProps({ form_id: "cleaning_request", step: 2, page: "/services/crystal-clean" })).toEqual({
      form_id: "cleaning_request",
      step: 2,
      page: "/services/crystal-clean",
    });
    expect(safeProps({ a: "ada@example.com", b: "Ada Obi", c: "+2348012345678", d: "x".repeat(81), e: Number.NaN })).toEqual({});
  });

  it("maps a path to the business it belongs to", () => {
    expect(unitForPath("/services/crystal-clean/request")).toBe("crystal_clean");
    expect(unitForPath("/work-with-thelma/compere?x=1")).toBe("compere");
    expect(unitForPath("/herhaven/conference")).toBe("events");
    expect(unitForPath("/herhaven")).toBe("herhaven");
    expect(unitForPath("/jobs/employers")).toBe("recruitment");
    expect(unitForPath("/")).toBe("site");
  });

  it("names a CTA by its path only, never its query, and external links generically", () => {
    expect(ctaIdForHref("/contact?need=press&name=Ada")).toBe("/contact");
    expect(ctaIdForHref("https://wa.me/234?text=Hello%20Ada")).toBe("external");
  });

  it("reads the platform from the user agent", () => {
    expect(platformOf("Mozilla/5.0 (Linux; Android 14; Pixel 7)")).toBe("android");
    expect(platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("ios");
    expect(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("desktop");
  });
});
