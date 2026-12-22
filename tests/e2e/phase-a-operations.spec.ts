import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

async function axe(page: import("@playwright/test").Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
}

test("Phase A board and day view show the demo operations layout, axe clean", async ({ page }) => {
  await page.goto("/admin/operations");
  await expect(page.getByRole("heading", { level: 1, name: "Operations" })).toBeVisible();
  await expect(page.getByText("Demo content").first()).toBeVisible();
  for (const column of ["Submitted", "Quoted", "Awaiting payment", "Confirmed", "Assigned", "In progress", "Completed"])
    await expect(page.getByRole("heading", { name: column, exact: true })).toBeVisible();
  await axe(page);
  await page.getByRole("link", { name: "Day view" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Day view" })).toBeVisible();
  await axe(page);
});

test("Phase A quote builder preview is labelled demo and axe clean", async ({ page }) => {
  await page.goto("/admin/operations/quotes/00000000-0000-4000-8000-000000000001");
  await expect(page.getByRole("heading", { level: 1, name: "Build quote" })).toBeVisible();
  await expect(page.getByText("Demo content").first()).toBeVisible();
  await expect(page.getByText("Office clean (demo) × 1")).toBeVisible();
  await axe(page);
});

test("Phase A guest status shows quote, payment and completion states, axe clean", async ({ page }) => {
  for (const state of ["quoted", "awaiting_payment", "confirmed", "completed"]) {
    await page.goto(`/r/CC-ABCDE?t=demo&state=${state}`);
    await expect(page.getByRole("heading", { level: 2, name: "Your booking" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Your quote" })).toBeVisible();
    await expect(page.getByText("Demo content")).toBeVisible();
    await axe(page);
  }
});
