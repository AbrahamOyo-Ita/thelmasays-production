import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("D-044: reports explain they open once connected, and are in More", async ({ page }) => {
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  await expect(page.getByText("Reports appear here once the database is connected.", { exact: false })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto("/admin/more");
  await expect(page.getByRole("link", { name: "Reports" })).toBeVisible();
});
