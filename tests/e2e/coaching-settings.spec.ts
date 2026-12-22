import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("coaching admin exposes the fee approval and scheduling controls", async ({ page }) => {
  await page.goto("/admin/operations/coaching");
  await expect(page.getByRole("heading", { name: "Coaching sessions" })).toBeVisible();
  await expect(page.getByLabel("Fee approved by Thelma")).toBeVisible();
  await expect(page.getByLabel("Buffer before, minutes")).toBeVisible();
  await expect(page.getByLabel("Reschedule cutoff, hours")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
