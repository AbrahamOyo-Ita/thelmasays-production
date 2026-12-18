import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Demo mode (no database): the pay link opens with the demo token, uploads are checked but not stored.
const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c636000010000050001a5f645400000000049454e44ae426082", "hex");

test("FND-PAY-10: pay by transfer, upload a receipt, see it was received, axe clean", async ({ page }) => {
  await page.goto("/pay/INV-2026-000001?t=demo");
  await expect(page.getByRole("heading", { level: 1, name: "INV-2026-000001" })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Pay ₦60,000 by bank transfer" }).click();
  const dialog = page.getByRole("dialog", { name: "Pay by bank transfer" });
  await expect(dialog.getByText("0000000000")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Copy account number" })).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);

  await dialog.getByRole("button", { name: "I have sent the money" }).click();
  const upload = page.getByRole("dialog", { name: "Upload your receipt" });
  const radii = await upload.getByLabel("Receipt or screenshot").evaluate((input) => ({
    classes: input.className,
    outer: getComputedStyle(input).borderRadius,
    chooser: getComputedStyle(input, "::file-selector-button").borderRadius,
  }));
  expect(radii.outer, radii.classes).toBe(radii.chooser);
  await upload.getByRole("button", { name: "Send receipt" }).click();
  await expect(upload.getByRole("alert")).toContainText("Choose a photo or PDF of your receipt.");
  await upload.getByLabel("Receipt or screenshot").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: png });
  await upload.getByRole("button", { name: "Send receipt" }).click();
  const done = page.getByRole("dialog", { name: "Receipt sent" });
  await expect(done.getByText(/TRF-[2-9A-Z]{7}/)).toBeVisible();
  await expect(done.getByText("(demo: nothing was stored)")).toBeVisible();
});

test("FND-PAY-10: a file that is not a receipt is refused with a clear message", async ({ page }) => {
  await page.goto("/pay/INV-2026-000001?t=demo");
  await page.getByRole("button", { name: /by bank transfer/ }).click();
  await page.getByRole("button", { name: "I have sent the money" }).click();
  await page.getByLabel("Receipt or screenshot").setInputFiles({ name: "evil.png", mimeType: "image/png", buffer: Buffer.from("<svg onload=alert(1)>") });
  await page.getByRole("button", { name: "Send receipt" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Send a JPG, PNG, WebP or PDF of your receipt.");
});

test("FND-PAY-10: an invoice number alone never opens a pay page", async ({ request }) => {
  expect((await request.get("/pay/INV-2026-000001")).status()).toBe(404);
  expect((await request.get(`/pay/INV-2026-000001?t=${"a".repeat(43)}`)).status()).toBe(404);
});

test("FND-PAY-10: admin finance explains it opens once connected", async ({ page }) => {
  await page.goto("/admin/finance");
  await expect(page.getByRole("heading", { level: 1, name: "Finance" })).toBeVisible();
  await expect(page.getByText("Payments open once sign-in and the database are connected.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
