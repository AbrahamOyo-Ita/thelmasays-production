import { expect, test } from "@playwright/test";

/**
 * Runs only against a deployment with Supabase and the database connected:
 * BASE_URL=... E2E_STAFF_EMAIL=... E2E_STAFF_PASSWORD=... (a unit manager without MFA duties)
 */
const email = process.env.E2E_STAFF_EMAIL;
const password = process.env.E2E_STAFF_PASSWORD;
test.skip(!email || !password, "Needs E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD against a connected environment");

test("signed-out visitors are sent to sign in and come back where they were going", async ({ page }) => {
  await page.goto("/admin/enquiries?view=won");
  await expect(page).toHaveURL(/\/admin\/sign-in\?next=%2Fadmin%2Fenquiries%3Fview%3Dwon/);
  await page.getByLabel("Work email").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/enquiries\?view=won/);
  await expect(page.getByText("Demo content")).toHaveCount(0);
});

test("wrong password says so without revealing whether the account exists", async ({ page }) => {
  await page.goto("/admin/sign-in");
  await page.getByLabel("Work email").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill("definitely-not-it-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText("That email and password do not match. Check both and try again.");
});
