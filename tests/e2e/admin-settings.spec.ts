import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("FND-ID-04: settings links to staff; staff page explains it opens once sign-in is connected, axe clean", async ({ page }) => {
  await page.goto("/admin/settings");
  await page.getByRole("link", { name: /Staff and invitations/ }).click();
  await expect(page).toHaveURL(/\/admin\/settings\/staff$/);
  await expect(page.getByRole("heading", { level: 1, name: "Staff" })).toBeVisible();
  await expect(page.getByText(/Inviting staff opens once sign-in and the database are connected/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send invitation" })).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});
