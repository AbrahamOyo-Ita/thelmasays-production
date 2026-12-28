import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// EVT-010, D-065: the Vision Board Picnic page (preview mode: no database in e2e).
test("picnic page shows the flyer facts, copyable bank details and the standard checkout", async ({ page, context }) => {
  await page.goto("/herhaven/vision-board-picnic");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Vision Board");
  await expect(page.getByRole("img", { name: /Vision Board Picnic flyer/ })).toBeVisible();
  const details = page.getByRole("list", { name: "Event details" });
  await expect(details).toContainText("9 January 2027");
  await expect(details).toContainText("Finger Park, Calabar");
  await expect(details).toContainText("₦15,000 per person");

  await expect(page.getByText("231 009 3425")).toBeVisible();
  await expect(page.getByText("ThelmaSays Productions").first()).toBeVisible();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy account number" }).click();
  await expect(page.getByText("account number copied")).toBeAttached();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("2310093425");

  // The checkout is the shared ticket checkout; the price comes from the event, not the page.
  await expect(page.getByRole("group", { name: "Choose tickets" })).toContainText("₦15,000");
  await expect(page.getByText("Time to be announced")).toBeVisible();

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("the generic event address sends visitors to the picnic page", async ({ page }) => {
  await page.goto("/events/vision-board-picnic");
  await expect(page).toHaveURL(/\/herhaven\/vision-board-picnic$/);
});
