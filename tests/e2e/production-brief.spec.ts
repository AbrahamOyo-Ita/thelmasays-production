import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("production brief accepts project details and a reference PDF", async ({ page }) => {
  await page.goto("/work-with-thelma/productions");
  await page.getByLabel("Service needed").fill("Video production");
  await page.getByLabel("Project summary").fill("Create a short event film for our conference");
  await page.getByLabel("Deliverables").fill("One final film and two short clips");
  await page.getByLabel("Deadline").fill("2027-04-01");
  await page.getByLabel("Budget range").fill("To discuss");
  await page.getByLabel("Reference links").fill("https://example.test/reference");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Your name").fill("Ada Obi");
  await page.getByLabel("Email", { exact: true }).fill("ada@example.test");
  await page.getByLabel("Reference files").setInputFiles({ name: "reference.pdf", mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n1 0 obj\n") });
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole("button", { name: "Send production brief" }).click();
  await expect(page.getByRole("heading", { name: "Your brief is in" })).toBeVisible();
  await expect(page.getByText(/PR-[2-9A-HJKMNP-TV-Z]{5}/)).toBeVisible();
  await expect(page.getByText("1 file received.")).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
});
