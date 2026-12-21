import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("WEB-001: page builder adds, orders and checks blocks (preview), axe clean", async ({ page }) => {
  await page.goto("/admin/content");
  await page.getByRole("link", { name: "Pages", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Pages", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "New page" }).click();
  await page.getByLabel("Title", { exact: true }).fill("Partner with us");
  await expect(page.getByLabel("Web address")).toHaveValue("partner-with-us");
  await page.getByLabel("Add a block").selectOption("faq");
  await page.getByRole("button", { name: "Add block" }).click();
  await expect(page.getByRole("heading", { name: "2. FAQ" })).toBeVisible();
  await page.getByRole("button", { name: "Move block 2 up" }).click();
  await expect(page.getByRole("heading", { name: "1. FAQ" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Check the highlighted blocks.")).toBeVisible();
});

test("WEB-001: an unknown page address is a 404", async ({ request }) => {
  expect((await request.get("/no-such-page-here")).status()).toBe(404);
});
