import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Supabase is not connected in CI or on staging yet: the screens render, explain that, and refuse politely.
const screens = [
  ["/admin/sign-in", "Sign in"],
  ["/admin/sign-in/code", "Enter your code"],
  ["/admin/sign-in/two-step-setup", "Set up two-step verification"],
  ["/admin/sign-in/forgot", "Reset your password"],
  ["/admin/sign-in/new-password", "Choose a new password"],
  ["/admin/sign-in/no-access", "This account has no staff access"],
  ["/admin/invite", "Join ThelmaSays"],
] as const;

for (const [path, title] of screens) {
  test(`auth screen ${path}: one H1, axe clean, noindex`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator("h1")).toHaveCount(1);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  });
}

test("FND-ID: sign-in explains it is not connected and never pretends to sign in", async ({ page }) => {
  await page.goto("/admin/sign-in");
  await expect(page.getByText("Sign-in is not switched on yet")).toBeVisible();
  await page.getByLabel("Work email").fill("thelma@example.com");
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Staff sign-in is not switched on yet");
  await expect(page).toHaveURL(/\/admin\/sign-in/);
});

test("password field can be shown and hidden", async ({ page }) => {
  await page.goto("/admin/sign-in");
  const pw = page.getByLabel("Password", { exact: true });
  await expect(pw).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(pw).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
});

test("open redirects are refused: next must stay inside /admin", async ({ page }) => {
  for (const evil of ["//evil.example/admin", "https://evil.example", "/admin/../account", "/administrator"]) {
    await page.goto(`/admin/sign-in?next=${encodeURIComponent(evil)}`);
    await expect(page.locator('input[name="next"]')).toHaveValue("/admin");
  }
  await page.goto(`/admin/sign-in?next=${encodeURIComponent("/admin/enquiries?view=won")}`);
  await expect(page.locator('input[name="next"]')).toHaveValue("/admin/enquiries?view=won");
});

test("idle sign-out reason is explained", async ({ page }) => {
  await page.goto("/admin/sign-in?reason=idle");
  await expect(page.getByText("You were signed out after 12 hours without activity.")).toBeVisible();
});

test("demo admin still opens while sign-in is not connected", async ({ page }) => {
  await page.goto("/admin/enquiries");
  await expect(page.getByRole("heading", { level: 1, name: "Enquiries" })).toBeVisible();
  await expect(page.getByText("Demo content").first()).toBeVisible();
});
