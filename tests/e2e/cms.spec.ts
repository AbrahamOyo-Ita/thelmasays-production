import { expect, test } from "@playwright/test";

/** WEB-003, WEB-015 */

test("draft previews are not public", async ({ request }) => {
  const res = await request.get("/preview/home");
  expect(res.status()).toBe(404);
});

test("videos load the provider player only after the visitor presses play", async ({ page }) => {
  await page.goto("/");
  const play = page.getByRole("button", { name: /Play video: Friday Turnup/ });
  await play.scrollIntoViewIfNeeded();
  await expect(page.locator('iframe[src*="youtube"]')).toHaveCount(0);
  await play.click();
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/RK5SynzkE00"]')).toHaveCount(1);
});

test("the content admin is not indexed", async ({ request }) => {
  const res = await request.get("/admin/content");
  expect(res.headers()["x-robots-tag"]).toContain("noindex");
});
