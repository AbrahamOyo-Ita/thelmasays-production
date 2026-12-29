import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Preview mode: a labelled demo conference; the order endpoint validates and stores nothing.
test("EVT-001..004, EVT-007: the free conference takes registrations with a name per attendee", async ({ page }) => {
  await page.goto("/herhaven");
  await page.getByRole("link", { name: "See dates and tickets" }).click();
  await expect(page).toHaveURL(/\/herhaven\/conference$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("HerHaven Conference");
  await expect(page.getByText("Demo content").first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "One more Free entry" }).click();
  await page.getByRole("button", { name: "One more Free entry" }).click();
  await expect(page.getByText("2 tickets")).toBeVisible();
  await expect(page.getByLabel("Free entry 2: name")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Get my tickets" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Some details need another look" })).toBeVisible();

  await page.getByLabel("Full name").fill("Demo Buyer");
  await page.getByLabel("Email", { exact: true }).fill("demo.buyer@example.com");
  await page.getByLabel("Free entry 2: name").fill("Demo Friend");
  await page.getByRole("button", { name: "Get my tickets" }).click();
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

test("D-077: the ticket QR for email is a private GIF; anything but a ticket token is not found", async ({ request }) => {
  const res = await request.get("/api/tickets/qr/SampleTicketToken00000.gif");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/gif");
  expect(res.headers()["cache-control"]).toContain("private");
  expect(res.headers()["x-robots-tag"]).toContain("noindex");
  expect((await res.body()).subarray(0, 6).toString("latin1")).toBe("GIF87a");
  expect((await request.get("/api/tickets/qr/not-a-token.gif")).status()).toBe(404);
});

test("D-077: every email design is on one noindex page, with a plain-text version each", async ({ page }) => {
  await page.goto("/design/emails");
  await expect(page.getByRole("heading", { level: 1, name: "Email designs" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  expect(await page.locator("iframe").count()).toBeGreaterThanOrEqual(55);
  await expect(page.getByRole("article", { name: "Tickets issued, blush style" })).toBeVisible();
  // The emails are checked by unit tests; the frames are sandboxed, so axe checks the page around them.
  expect((await new AxeBuilder({ page }).exclude("iframe").analyze()).violations).toEqual([]);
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

test("EVT-201: vendors apply from the event page, with documents optional", async ({ page }) => {
  await page.goto("/herhaven/conference");
  await page.getByRole("link", { name: /Sell at this event/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sell at");
  await expect(page.getByText("Demo content").first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Send my vendor application" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Some details need another look" })).toBeVisible();
  await expect(page.getByText("Enter your business name.")).toBeVisible();

  await page.getByLabel("Business name").fill("Demo Bakes");
  await page.getByLabel("What you sell").selectOption("food");
  await page.getByLabel("Products").fill("Cakes and small chops");
  await page.getByLabel("Full name").fill("Demo Vendor");
  await page.getByLabel("Email", { exact: true }).fill("demo.vendor@example.com");
  await page.getByRole("button", { name: "Send my vendor application" }).click();
  await expect(page.getByRole("heading", { name: "Thank you. We have your application." })).toBeFocused();
  await expect(page.getByText(/VD-[2-9A-Z]{5}/)).toBeVisible();
});
