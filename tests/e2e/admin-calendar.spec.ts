import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("admin calendar has day and week views and accessible controls", async ({ page }) => {
  await page.goto("/admin/calendar");
  await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Calendar views" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Weekly availability" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Date exceptions" })).toBeVisible();
  await page.getByRole("link", { name: "Day", exact: true }).click();
  await expect(page.getByRole("link", { name: "Day", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Week", exact: true }).click();
  await expect(page.getByRole("link", { name: "Week", exact: true })).toHaveAttribute("aria-current", "page");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
