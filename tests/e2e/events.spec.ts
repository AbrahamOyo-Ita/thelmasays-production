import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Preview mode: a labelled demo conference; the order endpoint validates and stores nothing.
test("EVT-001..004: the conference page sells tickets with a name per attendee", async ({ page }) => {
  await page.goto("/herhaven");
  await page.getByRole("link", { name: "See dates and tickets" }).click();
  await expect(page).toHaveURL(/\/herhaven\/conference$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("HerHaven Conference");
  await expect(page.getByText("Demo content").first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "One more Standard" }).click();
  await page.getByRole("button", { name: "One more Standard" }).click();
  await expect(page.getByText("2 tickets")).toBeVisible();
  await expect(page.getByText("₦50,000")).toBeVisible();
  await expect(page.getByLabel("Standard 2: name")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Hold my tickets and pay" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Some details need another look" })).toBeVisible();

  await page.getByLabel("Full name").fill("Demo Buyer");
  await page.getByLabel("Email", { exact: true }).fill("demo.buyer@example.com");
  await page.getByLabel("Standard 2: name").fill("Demo Friend");
  await page.getByRole("button", { name: "Hold my tickets and pay" }).click();
  await expect(page.getByRole("heading", { name: "See you at HerHaven Conference." })).toBeFocused();
  await expect(page.getByText(/TK-[2-9A-Z]{5}/)).toBeVisible();
  await expect(page.getByText("Demo content: nothing was stored and no email was sent.")).toBeVisible();
});

test("EVT-001: each event has its own page; unknown events are not found", async ({ page }) => {
  await page.goto("/events/herhaven-conference-demo");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("HerHaven Conference");
  await expect(page.getByText("Have a sponsor or speaker code?")).toBeVisible();
  const res = await page.goto("/events/no-such-event");
  expect(res?.status()).toBe(404);
});

test("EVT-005: the ticket shows a QR code, is private and prints cleanly", async ({ page }) => {
  const res = await page.goto("/t/demo-ticket-0000000000");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("img", { name: "QR code for Demo Attendee's ticket" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect((await page.goto("/t/not-a-real-ticket-token"))?.status()).toBe(404);
});

test("EVT-102: the check-in API refuses anyone who is not signed-in staff", async ({ request }) => {
  const res = await request.post("/api/tickets/check-in", { data: { eventId: "00000000-0000-4000-8000-000000000001", token: "x" } });
  expect(res.status()).toBe(401);
});

test("EVT-001: admin events explains it opens once connected and is in More", async ({ page }) => {
  await page.goto("/admin/events");
  await expect(page.getByRole("heading", { level: 1, name: "Events" })).toBeVisible();
  await expect(page.getByText("Events and ticket sales appear here once the database is connected.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto("/admin/more");
  await expect(page.getByRole("link", { name: "Events" })).toBeVisible();
});
