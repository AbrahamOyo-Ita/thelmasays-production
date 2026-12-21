import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("WEB-005: footer policy links open a policy page, axe clean", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page).toHaveURL(/\/policies\/privacy$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Privacy notice");
  await expect(page.getByText("This policy is in legal review.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect((await page.request.get("/policies/not-a-policy")).status()).toBe(404);
});

test("WEB-006: services without an approved price ask for a quote", async ({ page }) => {
  await page.goto("/work-with-thelma");
  await expect(page.locator("#speaking").getByText("Request a quote")).toBeVisible();
});

test("WEB-013: banner endpoint answers without a database", async ({ request }) => {
  const res = await request.get("/api/announcement");
  expect(res.ok()).toBe(true);
  expect(await res.json()).toEqual({ announcement: null });
});

test("admin site content: cards, prices, policies and banner (preview), axe clean", async ({ page }) => {
  await page.goto("/admin/content");
  await page.getByRole("link", { name: "Site, prices and policies" }).click();
  await expect(page.getByRole("heading", { name: "Site content", level: 1 })).toBeVisible();
  await page.getByText("Speaking", { exact: true }).click();
  await page.locator("#service\\.speaking-mode").selectOption("from");
  await page.locator("#service\\.speaking-price").fill("abc");
  await page.locator("#service\\.speaking-price").locator("xpath=ancestor::form").getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Enter the price in naira, like 150,000.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
