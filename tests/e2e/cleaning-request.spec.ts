import { expect, test, type Page } from "@playwright/test";

function tomorrowPlus(days: number) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

async function fillToContact(page: Page) {
  await page.goto("/services/crystal-clean/request");
  await page.getByText("Office", { exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Property type").selectOption("Office");
  await page.getByLabel("Number of rooms").fill("6");
  await page.getByLabel("Preferred date").fill(tomorrowPlus(3));
  await page.getByText("Morning", { exact: true }).click();
  await page.getByLabel("Area").selectOption("Calabar Municipal");
  await page.getByLabel("Street address").fill("12 Marian Road");
  await page.getByLabel("Nearest landmark").fill("Opposite the filling station");
  await page.getByRole("button", { name: "Continue" }).click();
}

test("CLN flow: guest submits an office request and gets a CC- reference", async ({ page }) => {
  await fillToContact(page);
  await page.getByLabel("Your name").fill("Ada Obi");
  await page.getByLabel("Phone number").fill("0803 123 4567");
  await page.getByText("Contact me about this cleaning request").click();
  await page.getByRole("button", { name: "Request my clean" }).click();
  await expect(page.getByText("Your reference", { exact: true })).toBeVisible();
  await expect(page.getByText(/^CC-[2-9A-HJKMNP-TV-Z]{5}$/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Message us on WhatsApp" })).toHaveAttribute("href", /CC-/);
  // FND-ID-02: the private tracking link opens the status (demo without a database, and labelled so).
  const reference = (await page.getByText(/^CC-[2-9A-HJKMNP-TV-Z]{5}$/).textContent())!;
  await page.getByRole("link", { name: "Track my request" }).click();
  await expect(page.getByRole("heading", { level: 1, name: reference })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  await expect(page.getByText("Received").first()).toBeVisible();
});

test("validation: error summary lists missing fields and links to them", async ({ page }) => {
  await page.goto("/services/crystal-clean/request");
  await page.getByRole("button", { name: "Continue" }).click();
  const summary = page.locator('[aria-labelledby="error-summary-title"]');
  await expect(summary).toContainText("Choose the kind of clean you need.");
});

test("CLN-001: reload keeps the draft", async ({ page }) => {
  await fillToContact(page);
  await page.getByLabel("Your name").fill("Ada Obi");
  await page.reload();
  await expect(page.getByText("We kept your answers from last time.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Ada Obi");
});

test("CLN-002: double tap submits once and shows one reference", async ({ page }) => {
  await fillToContact(page);
  await page.getByLabel("Your name").fill("Ada Obi");
  await page.getByLabel("Phone number").fill("08031234567");
  await page.getByText("Contact me about this cleaning request").click();
  const button = page.getByRole("button", { name: "Request my clean" });
  let posts = 0;
  page.on("request", (r) => r.method() === "POST" && r.url().includes("/services/crystal-clean/request") && posts++);
  await button.dblclick();
  await expect(page.getByText("Your reference", { exact: true })).toBeVisible();
  expect(posts).toBe(1);
});

test("phone validation explains the expected format", async ({ page }) => {
  await fillToContact(page);
  await page.getByLabel("Your name").fill("Ada");
  await page.getByLabel("Phone number").fill("0803 12");
  await page.getByText("Contact me about this cleaning request").click();
  await page.getByRole("button", { name: "Request my clean" }).click();
  await expect(page.locator('[aria-labelledby="error-summary-title"]')).toContainText("Enter a Nigerian number like 0803 123 4567.");
});
