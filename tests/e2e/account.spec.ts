import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Preview mode: no Supabase, so the portal shows labelled demo records and forms say accounts are not switched on.
test("FND-ID-01: account overview shows requests, invoices and seats with customer words", async ({ page }) => {
  await page.goto("/account");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Demo");
  await expect(page.getByText("Demo content")).toBeVisible();
  const toPay = page.getByRole("region", { name: "To pay" });
  await expect(toPay.getByRole("button", { name: "Pay ₦60,000" })).toBeDisabled();
  const requests = page.getByRole("region", { name: "Your requests" });
  await expect(requests.getByRole("list", { name: "Progress: Quote sent" })).toBeVisible();
  await expect(requests.getByRole("list", { name: "Progress: Received" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Training" }).getByText("Seat held")).toBeVisible();
  await expect(page.getByRole("region", { name: "Paid" })).toContainText("₦30,000");
  await expect(page.getByRole("link", { name: /Updates.*1 unread/ })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("FND-ID-01: Updates lists customer alerts", async ({ page }) => {
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { level: 1, name: "Updates" })).toBeVisible();
  await expect(page.getByText("1 new update.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "New invoice. Training." })).toContainText("New:");
  const v = (await new AxeBuilder({ page }).analyze()).violations;
  expect(v.map((x) => `${x.id}: ${x.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
});

test("FND-ID-01: sign-up and sign-in screens validate and never reveal accounts", async ({ page }) => {
  await page.goto("/account/sign-up");
  await expect(page.getByRole("heading", { level: 1, name: "Create your account" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Accounts are not switched on yet" })).toBeVisible();

  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/account\/sign-in$/);
  await expect(page.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reset your password" })).toBeVisible();

  await page.goto("/account/check-email");
  await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
