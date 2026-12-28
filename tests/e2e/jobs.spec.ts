import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pdf = Buffer.from("%PDF-1.4\n" + " ".repeat(64));

test("REC-201..202: jobs list, job page with apply form (demo), axe clean", async ({ page }) => {
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your next role");
  await expect(page.getByText("Demo content").first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: /Store supervisor/ }).click();
  await expect(page).toHaveURL(/\/jobs\/demo-store-supervisor$/);
  await expect(page.getByRole("heading", { name: "Apply for this role" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Send my application" }).click();
  await expect(page.getByText("Enter your full name.")).toBeVisible();
  await page.getByLabel("Full name").fill("Ada Obi");
  await page.getByLabel("Email", { exact: true }).fill("ada@example.com");
  await page.getByLabel("Your CV").setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send my application" }).click();
  await expect(page.getByText(/Your reference is JA-/)).toBeVisible();
  await expect(page.getByText("Demo content: nothing was stored.")).toBeVisible();
});

test("REC-001: employer registration (demo)", async ({ page }) => {
  await page.goto("/jobs");
  await page.getByRole("link", { name: "Register as an employer" }).click();
  await expect(page).toHaveURL(/\/jobs\/employers$/);
  await page.getByLabel("Organisation").fill("Acme Ltd");
  await page.getByLabel("Your name").fill("Hauwa Bello");
  await page.getByLabel("Work email").fill("hr@acme.example");
  await page.getByRole("button", { name: "Register as an employer" }).click();
  await expect(page.getByText("Thank you. We will be in touch.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("apply API refuses a file that is not a CV", async ({ request }) => {
  const res = await request.post("/api/jobs/apply", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    multipart: { vacancyId: "00000000-0000-4000-8000-00000000f001", fullName: "A B", email: "a@b.co", consent: "yes", cv: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") } },
  });
  expect(res.status()).toBe(422);
  expect((await res.json()).error.fields.cv).toMatch(/PDF or Word/);
});
