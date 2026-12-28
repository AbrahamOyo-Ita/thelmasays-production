import { expect, test } from "@playwright/test";

/**
 * NFR-PERF-02 (D-075): every public page downloads under 150 KiB of JavaScript, compressed, counting everything it
 * loads before the visitor does anything (lazy chunks and prefetches included). Next and React alone are about
 * 135 KiB, so this leaves about 15 KiB for the site's own code: a new dependency or an eager import shows up here.
 * Lighthouse CI asserts the same budget on its five pages.
 */
const BUDGET = 150 * 1024;

const PAGES = [
  "/",
  "/about",
  "/contact",
  "/herhaven",
  "/herhaven/conference",
  "/herhaven/vision-board-picnic",
  "/insights",
  "/jobs",
  "/jobs/employers",
  "/newsletter/confirm",
  "/payments/return",
  "/policies/privacy",
  "/services",
  "/services/coaching",
  "/services/crystal-clean",
  "/services/crystal-clean/request",
  "/services/training",
  "/verify",
  "/work-with-thelma",
  "/work-with-thelma/compere",
  "/work-with-thelma/press-kit",
  "/work-with-thelma/productions",
  "/work-with-thelma/speaking",
];

test.describe("JavaScript budget", () => {
  test.skip(({ isMobile }) => !isMobile, "measured once, on the mobile project");

  for (const path of PAGES) {
    test(`${path} loads under 150 KiB of JavaScript`, async ({ page }) => {
      const sizes: Promise<number>[] = [];
      page.on("requestfinished", (r) => {
        if (r.resourceType() === "script") sizes.push(r.sizes().then((s) => s.responseBodySize));
      });
      await page.goto(path, { waitUntil: "networkidle" });
      await page.waitForTimeout(1000); // idle-time and lazy chunks
      const total = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
      expect(total, `${path}: ${(total / 1024).toFixed(1)} KiB of JavaScript`).toBeLessThan(BUDGET);
    });
  }
});
