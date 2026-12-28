import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("insights list and article read from the CMS (demo), axe clean", async ({ page }) => {
  await page.goto("/insights");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Notes from");
  await expect(page.getByText("Demo content").first()).toBeVisible();
  await page.getByRole("link", { name: "Hiring", exact: true }).click();
  await expect(page).toHaveURL(/topic=hiring/);
  await page.getByRole("link", { name: /hiring checklist/i }).click();
  await expect(page).toHaveURL(/\/insights\/hiring-checklist$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The hiring checklist we give every employer");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("unknown article is a 404", async ({ page }) => {
  const res = await page.goto("/insights/not-a-real-article");
  expect(res?.status()).toBe(404);
});

test("newsletter sign-up and confirm page", async ({ page }) => {
  await page.goto("/insights");
  const main = page.getByRole("main");
  await main.getByLabel("Email address").fill("reader@example.com");
  await main.getByRole("button", { name: "Send me letters" }).click();
  await expect(main.getByText("Check your inbox")).toBeVisible();
  await page.goto("/newsletter/confirm?t=abc");
  await expect(page.getByRole("button", { name: "Confirm my email" })).toBeVisible();
});

test("admin content: list, editor, cover upload and preview (demo), axe clean", async ({ page }) => {
  await page.goto("/admin/content");
  await expect(page.getByRole("heading", { name: "Content", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "New article" }).click();
  await page.getByLabel("Title", { exact: true }).fill("A calm event day");
  await expect(page.getByLabel("Web address")).toHaveValue("a-calm-event-day");
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(64).fill(0)]);
  await page.locator("input[type=file]").setInputFiles({ name: "c.jpg", mimeType: "image/jpeg", buffer: jpg });
  await expect(page.getByRole("button", { name: "Remove" })).toBeVisible();
  await page.getByLabel("Describe the image").fill("Abstract test pattern");
  await page.getByLabel("Article text").fill("## Heading\n\nText with **bold**.");
  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByRole("heading", { name: "Heading", level: 2 })).toBeVisible();
  const axe = await new AxeBuilder({ page }).exclude("[data-nextjs-toast]").analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByText("Connect the database to save articles")).toBeVisible();
});

test("media route refuses odd paths", async ({ request }) => {
  expect((await request.get("/api/media/receipts/x.jpg")).status()).toBe(404);
  expect((await request.post("/api/media/upload", { multipart: { file: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") } } })).status()).toBe(422);
});
