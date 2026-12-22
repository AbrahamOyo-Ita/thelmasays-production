import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Preview mode: only the labelled demo number answers.
test("TRN-006: anyone can verify a certificate by number", async ({ page }) => {
  await page.goto("/verify");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Verify a");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Certificate number").fill("tc-demoa-demob");
  await page.getByRole("button", { name: "Check certificate" }).click();
  await expect(page).toHaveURL(/\/verify\/TC-DEMOA-DEMOB$/);
  await expect(page.getByText("Genuine and valid")).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Demo Participant" })).toBeVisible();
  await expect(page.getByText("TC-DEMOA-DEMOB", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto("/verify/TC-22222-22222");
  await expect(page.getByRole("heading", { level: 1, name: "We could not find that certificate" })).toBeVisible();
});
