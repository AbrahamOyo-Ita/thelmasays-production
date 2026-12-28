import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Preview mode: demo cohorts, labelled, nothing stored.
test("TRN-002: register for a paid cohort and land on the pay page with bank details open", async ({ page }) => {
  await page.goto("/services/training");
  await expect(page.getByRole("heading", { level: 2, name: "Upcoming cohorts" })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  await expect(page.getByText("4 seats left")).toBeVisible();
  expect((await new AxeBuilder({ page }).exclude("iframe").analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Register and pay ₦60,000" }).click();
  const dialog = page.getByRole("dialog", { name: "Demo programme title" });
  await dialog.getByRole("button", { name: "Register and pay ₦60,000" }).click();
  await expect(dialog.getByText("Enter your full name.")).toBeVisible();
  await expect(dialog.getByText("Enter a valid email so we can send your confirmation.")).toBeVisible();
  await dialog.getByLabel("Full name").fill("Test Person");
  await dialog.getByLabel("Email").fill("test@example.test");
  await dialog.getByLabel("Phone").fill("12");
  await dialog.getByRole("button", { name: "Register and pay ₦60,000" }).click();
  await expect(dialog.getByText("Enter a Nigerian phone number, like 0803 123 4567.")).toBeVisible();
  await dialog.getByLabel("Phone").fill("0803 123 4567");
  await dialog.getByRole("button", { name: "Register and pay ₦60,000" }).click();

  await expect(page).toHaveURL(/\/pay\/INV-2026-000001\?t=demo&open=1$/);
  await expect(page.getByRole("dialog", { name: "Pay by bank transfer" })).toBeVisible();
});

test("TRN-003: a full cohort offers the waitlist", async ({ page }) => {
  await page.goto("/services/training");
  await expect(page.getByText("Full: join the waitlist")).toBeVisible();
  await page.getByRole("button", { name: "Join the waitlist" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Demo free taster" });
  await dialog.getByLabel("Full name").fill("Wait Person");
  await dialog.getByLabel("Email").fill("wait@example.test");
  await dialog.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByRole("dialog", { name: "You are on the waitlist" })).toBeVisible();
  await expect(page.getByText(/Reference TR-[2-9A-Z]{5}/)).toBeVisible();
});

test("services links to training cohorts", async ({ page }) => {
  await page.goto("/services");
  await page.getByRole("main").getByRole("link", { name: /Training/ }).click();
  await expect(page).toHaveURL(/\/services\/training$/);
});

test("TRN-001: admin training explains it opens once connected and is in More", async ({ page }) => {
  await page.goto("/admin/training");
  await expect(page.getByRole("heading", { level: 1, name: "Training" })).toBeVisible();
  await expect(page.getByText("Training opens once sign-in and the database are connected.", { exact: false })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto("/admin/more");
  await expect(page.getByRole("link", { name: "Training" })).toBeVisible();
});
