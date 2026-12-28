import { expect, test, type Page } from "@playwright/test";

/**
 * Live-only checks (FND-ID-01, FND-ID-05, FND-ID-06). They need the real Supabase project and test accounts, so they
 * skip unless these are set (never commit them):
 *   E2E_LIVE=1
 *   E2E_FINANCE_EMAIL / E2E_FINANCE_PASSWORD   a finance officer whose two-step setup is NOT finished
 *   E2E_STAFF_EMAIL / E2E_STAFF_PASSWORD       any staff account without a factor
 *   E2E_SIGNUP_DOMAIN                          a domain whose mail you can discard, for the sign-up check
 * Run: E2E_LIVE=1 BASE_URL=https://staging... pnpm exec playwright test tests/e2e/live-auth.spec.ts --project=desktop
 */
const live = process.env.E2E_LIVE === "1";
test.skip(!live, "Live Supabase checks: set E2E_LIVE=1 and the test accounts");

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/admin/sign-in");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("FND-ID-05: a finance user without two-step sign-in is sent to set it up and cannot open finance", async ({ page }) => {
  test.skip(!process.env.E2E_FINANCE_EMAIL, "E2E_FINANCE_EMAIL not set");
  await signIn(page, process.env.E2E_FINANCE_EMAIL!, process.env.E2E_FINANCE_PASSWORD!);
  await expect(page).toHaveURL(/\/admin\/sign-in\/two-step-setup/);
  await page.goto("/admin/finance");
  await expect(page).toHaveURL(/\/admin\/sign-in\/two-step-setup/);
});

test("FND-ID-06: after 12 idle hours the next request signs staff out", async ({ page, context }) => {
  test.skip(!process.env.E2E_STAFF_EMAIL, "E2E_STAFF_EMAIL not set");
  await signIn(page, process.env.E2E_STAFF_EMAIL!, process.env.E2E_STAFF_PASSWORD!);
  await expect(page).toHaveURL(/\/admin(\/|$)/);
  const cookies = await context.cookies();
  const active = cookies.find((c) => c.name === "ts_admin_active");
  expect(active, "idle cookie is set after sign-in").toBeTruthy();
  // Pretend the last request was 12 hours and 1 minute ago.
  await context.addCookies([{ ...active!, value: String(Date.now() - (12 * 60 + 1) * 60_000) }]);
  await page.goto("/admin/enquiries");
  await expect(page).toHaveURL(/\/admin\/sign-in\?reason=idle/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/sign-in/);
});

test("FND-ID-01: a new customer cannot open the portal before confirming their email", async ({ page }) => {
  test.skip(!process.env.E2E_SIGNUP_DOMAIN, "E2E_SIGNUP_DOMAIN not set");
  const email = `e2e-${Date.now()}@${process.env.E2E_SIGNUP_DOMAIN}`;
  await page.goto("/account/sign-up");
  await page.getByLabel("Your name").fill("E2E Customer");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a long test passphrase 2026");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page).toHaveURL(/\/account\/check-email/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account\/(sign-in|check-email)/);
  // Same screen for an email that already exists: no enumeration.
  await page.goto("/account/sign-up");
  await page.getByLabel("Your name").fill("E2E Customer");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a long test passphrase 2026");
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page).toHaveURL(/\/account\/check-email/);
});
