import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

type Sent = [string, { name: string; data?: Record<string, unknown> }];

// The Vercel script is not loaded outside Vercel; a stand-in window.va records what would be sent (PRD section 22).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __sent: unknown[] }).__sent = [];
    (window as unknown as { va: (...a: unknown[]) => void }).va = (...a: unknown[]) => (window as unknown as { __sent: unknown[] }).__sent.push(a);
  });
});
const sent = (page: import("@playwright/test").Page) => page.evaluate(() => (window as unknown as { __sent: Sent[] }).__sent);

test("analytics: a CTA click and a form start are sent as codes, with no personal data", async ({ page }) => {
  await page.goto("/services/crystal-clean/request");
  await page.locator("form[data-track-form='cleaning_request'] input, form[data-track-form='cleaning_request'] button").first().focus();
  await expect.poll(async () => (await sent(page)).map(([, e]) => e.name)).toContain("form_started");
  const started = (await sent(page)).find(([, e]) => e.name === "form_started")![1];
  expect(started.data).toEqual({ form_id: "cleaning_request", unit: "crystal_clean" });

  await page.goto("/");
  // dispatchEvent: the sticky pill nav can sit over a link mid-scroll; the listener only needs the click event.
  await page.locator("main a[data-cta]").first().dispatchEvent("click");
  await expect.poll(async () => (await sent(page)).map(([, e]) => e.name)).toContain("cta_clicked");
  const click = (await sent(page)).find(([, e]) => e.name === "cta_clicked")![1];
  expect(Object.keys(click.data ?? {}).sort()).toEqual(["cta_id", "page", "unit"]);
  expect(JSON.stringify(click.data)).not.toMatch(/@|\?/);
});

test("analytics: the newsletter form reports its submission once the server accepts it", async ({ page }) => {
  await page.goto("/insights");
  const form = page.locator("main form[data-track-form='newsletter']");
  await form.getByLabel("Email address").fill("reader@example.com");
  await form.getByRole("button").click();
  await expect(page.getByText("Almost there.")).toBeVisible();
  await expect.poll(async () => (await sent(page)).filter(([, e]) => e.name === "form_submitted").length).toBe(1);
  expect(JSON.stringify(await sent(page))).not.toContain("reader@example.com");
});

test("payment return page: no 404 after card checkout, honest next steps, axe clean", async ({ page }) => {
  const res = await page.goto("/payments/return?reference=PAY-7K3Q9ABC&trxref=PAY-7K3Q9ABC");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("confirming it");
  await expect(page.getByText("PAY-7K3Q9ABC")).toBeVisible();
  await expect(page.getByRole("link", { name: "See my account" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // A made-up reference is never echoed back.
  await page.goto("/payments/return?reference=%3Cscript%3E");
  await expect(page.getByText("Your payment reference is")).toHaveCount(0);
});

test("error reports: accepted quietly, malformed or cross-site ones ignored", async ({ request }) => {
  const ok = await request.post("/api/errors", {
    data: JSON.stringify({ kind: "error", name: "TypeError", message: "x is undefined", frames: ["/_next/static/chunks/a.js:1:2"], path: "/about" }),
  });
  expect(ok.status()).toBe(204);
  expect((await request.post("/api/errors", { data: "not json" })).status()).toBe(204);
  expect((await request.post("/api/errors", { data: "{}", headers: { origin: "https://evil.example" } })).status()).toBe(204);
});

test("error reports: an uncaught browser error reaches /api/errors scrubbed, from the pre-paint reporter", async ({ page }) => {
  await page.goto("/about");
  const report = page.waitForRequest((r) => r.url().endsWith("/api/errors") && r.method() === "POST");
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("Payment failed for ada.obi@example.com on 08031234567");
    });
  });
  const body = JSON.parse((await report).postData() ?? "{}") as Record<string, unknown>;
  expect(body).toMatchObject({ kind: "error", name: "Error", path: "/about" });
  expect(String(body.message)).toContain("[email]");
  expect(JSON.stringify(body)).not.toMatch(/ada\.obi|08031234567/);
});
