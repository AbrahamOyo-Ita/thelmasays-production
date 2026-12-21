import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("coaching page exposes a clear state before session types are published", async ({ page }) => {
  await page.goto("/services/coaching");
  await expect(page.getByRole("heading", { level: 1, name: "Book a coaching session" })).toBeVisible();
  await expect(page.getByText("Session bookings will appear here when Thelma publishes her session types and availability.")).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations).toEqual([]);
});
