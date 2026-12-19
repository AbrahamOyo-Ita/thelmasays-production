import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("press kit shows named empty slots without invented content or broken downloads", async ({ page }) => {
  await page.goto("/work-with-thelma/press-kit");
  await expect(page.getByRole("heading", { level: 1, name: "Press kit" })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Biography" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Speaking topics" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Primary headshot" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Secondary headshot" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Download/ })).toHaveCount(0);
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations).toEqual([]);
});
