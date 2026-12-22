import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("ADM-001: manifest has the agreed id, scope and start_url", async ({ request }) => {
  const m = await (await request.get("/admin/manifest.webmanifest")).json();
  expect(m).toMatchObject({ id: "/admin", start_url: "/admin", scope: "/admin", display: "standalone", name: "ThelmaSays Business" });
  expect(m.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
});

test("ADM-003: notification permission is never requested on load", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __asked: number }).__asked = 0;
    if ("Notification" in window) {
      Notification.requestPermission = () => {
        (window as unknown as { __asked: number }).__asked++;
        return Promise.resolve("default");
      };
    }
  });
  await page.goto("/admin");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBe(0);
});

test("Today view: demo label, collections in naira, axe clean, noindex", async ({ page }) => {
  const res = await page.goto("/admin");
  expect(res?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page.getByText("Demo content").first()).toBeVisible();
  // The figure, plus the screen-reader table behind the trend line.
  await expect(page.getByText("₦185,000").first()).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious, JSON.stringify(serious.map((v) => v.id))).toEqual([]);
});

test("approve shows a confirm dialog restating object and amount", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: /Approve Refund approval/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("CC-7K3Q9");
  await expect(dialog).toContainText("₦30,000");
  await dialog.getByRole("button", { name: "Approve ₦30,000 refund" }).click();
  await expect(page.getByText(/Approved \(demo\)/)).toBeVisible();
});

test("push test endpoint rejects unknown push hosts", async ({ request }) => {
  const res = await request.post("/api/push/test", { data: { subscription: { endpoint: "https://evil.example.com/x", keys: { p256dh: "a".repeat(20), auth: "b".repeat(10) } } } });
  expect(res.status()).toBe(400);
  expect((await res.json()).error.code).toBe("VALIDATION_FAILED");
});
