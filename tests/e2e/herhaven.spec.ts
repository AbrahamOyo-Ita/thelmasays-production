import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Preview mode: labelled demo programmes; the apply endpoint validates and stores nothing.
test("HHV-001, HHV-002: HerHaven lists programmes and takes an application with typed questions", async ({ page }) => {
  await page.goto("/herhaven");
  await expect(page.getByRole("heading", { level: 2, name: "Open for applications" })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  await expect(page.getByText("Mentorship · Demo cohort")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("link", { name: "Apply to Demo mentorship programme" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Demo mentorship programme");
  await expect(page.getByLabel("Which area?")).toBeVisible();
  await expect(page.getByLabel(/CV or profile/)).toHaveAttribute("type", "file");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Send my application" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Some details need another look" })).toBeVisible();
  await expect(page.getByText("Enter your full name.")).toBeVisible();

  await page.getByLabel("Full name").fill("Demo Applicant");
  await page.getByLabel("Email", { exact: true }).fill("demo.applicant@example.com");
  await page.getByLabel("Why do you want a mentor now?").fill("To grow my business.");
  await page.getByLabel("Which area?").selectOption("Business");
  await page.getByRole("button", { name: "Send my application" }).click();
  await expect(page.getByRole("heading", { name: "Thank you. We have your application." })).toBeFocused();
  await expect(page.getByText(/HH-[2-9A-Z]{5}/)).toBeVisible();
  await expect(page.getByText("Demo content: nothing was stored.")).toBeVisible();
});

test("HHV-003: the account shows the application status in customer words", async ({ page }) => {
  await page.goto("/account");
  const panel = page.getByRole("region", { name: "HerHaven" });
  await expect(panel).toContainText("Demo mentorship programme");
  await expect(panel).toContainText("Being reviewed");
});
