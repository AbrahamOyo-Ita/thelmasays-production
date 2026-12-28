import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Preview mode: no sign-in or database, so demo alerts are shown and labelled.
test("NTF-009: inbox lists alerts with priority, delivery state and filters", async ({ page }) => {
  await page.goto("/admin/inbox");
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  await expect(page.getByRole("link", { name: "Notifications, 2 unread" })).toBeVisible();
  const alerts = page.getByRole("region", { name: "Alerts" }).getByRole("listitem");
  await expect(alerts).toHaveCount(4);
  await expect(alerts.first()).toContainText("Transfer receipt to check. Crystal Clean.");
  await expect(alerts.first()).toContainText("Sent to your devices");
  await expect(page.getByText("In your morning digest")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("link", { name: "Critical", exact: true }).click();
  await expect(page).toHaveURL(/priority=critical/);
  await expect(alerts).toHaveCount(1);
  await page.getByRole("link", { name: "Unread", exact: true }).click();
  await expect(page).toHaveURL(/unread=1/);
  await expect(page.getByText("No alerts match these filters.")).toBeVisible();
  await page.getByRole("link", { name: "All", exact: true }).click();
  await expect(alerts).toHaveCount(4);
});

test("NTF-010, ADM-003: alert settings show quiet hours, kinds, businesses and device setup", async ({ page }) => {
  await page.goto("/admin/settings/notifications");
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
  await expect(page.getByLabel("Quiet from")).toHaveValue("22:00");
  await expect(page.getByLabel("Until")).toHaveValue("07:00");
  await expect(page.getByLabel("Payments")).toHaveValue("default");
  await expect(page.getByLabel("Crystal Clean")).toBeVisible();
  await expect(page.getByText("Turn on notifications", { exact: true })).toBeVisible();
  await expect(page.getByText("No devices yet.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("settings lists notifications and the audit log", async ({ page }) => {
  await page.goto("/admin/settings");
  await expect(page.getByRole("link", { name: /Notifications and devices/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Audit log/ })).toBeVisible();
});

test("the open-from-push link never errors without a session", async ({ request }) => {
  const res = await request.get("/admin/inbox/0193f2aa-0000-7000-8000-000000000001", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toMatch(/\/admin\/inbox$/);
});

test("cron routes refuse callers without the secret", async ({ request }) => {
  for (const path of ["/api/cron/notifications", "/api/cron/digest"]) {
    expect((await request.get(path)).status()).toBe(401);
    expect((await request.get(path, { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  }
});

test("FND-AUD-03: audit log filters live in the URL", async ({ page }) => {
  await page.goto("/admin/settings/audit");
  await expect(page.getByRole("heading", { level: 1, name: "Audit log" })).toBeVisible();
  await expect(page.getByText("Bank transfer approved")).toBeVisible();
  await page.getByLabel("Action", { exact: true }).selectOption("bank_transfer");
  await page.getByLabel("From").fill("2026-12-01");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(/action=bank_transfer/);
  await expect(page).toHaveURL(/from=2026-12-01/);
  await expect(page.getByLabel("Action", { exact: true })).toHaveValue("bank_transfer");
  await expect(page.getByRole("link", { name: "Clear" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("FND-AUTH-06: emergency access explains the hour, needs a reason and shows who has access", async ({ page }) => {
  await page.goto("/admin/settings");
  await page.getByRole("link", { name: /Emergency access/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Emergency access" })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  await expect(page.getByLabel("Business")).toBeVisible();
  await expect(page.getByLabel("Why do you need access?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open 1 hour of access" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Active now" })).toContainText("Demo manager · Training");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
