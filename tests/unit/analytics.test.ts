import { describe, expect, it } from "vitest";
import { platformOf, safeProps } from "@/lib/analytics";

describe("analytics (PRD section 22)", () => {
  it("keeps short codes and numbers, drops anything that could be personal data", () => {
    expect(safeProps({ form_id: "cleaning_request", step: 2, page: "/services/crystal-clean" })).toEqual({
      form_id: "cleaning_request",
      step: 2,
      page: "/services/crystal-clean",
    });
    expect(safeProps({ a: "ada@example.com", b: "Ada Obi", c: "+2348012345678", d: "x".repeat(81), e: Number.NaN })).toEqual({});
  });

  it("reads the platform from the user agent", () => {
    expect(platformOf("Mozilla/5.0 (Linux; Android 14; Pixel 7)")).toBe("android");
    expect(platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("ios");
    expect(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("desktop");
  });
});
