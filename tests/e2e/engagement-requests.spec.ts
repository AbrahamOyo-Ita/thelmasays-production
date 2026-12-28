import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function fillEvent(page: Page, kind: "compere" | "speaking") {
  await page.goto(`/work-with-thelma/${kind}`);
  await page.getByLabel("Organiser").fill("Example organiser");
  await page.getByLabel("Organisation").fill("Example Ltd");
  await page.getByLabel("Event name").fill("Example conference");
  await page.getByLabel("Event type").fill("Conference");
  await page.getByLabel("Start date and time (West Africa Time)").fill("2027-02-20T10:00");
  await page.getByLabel("End date and time (West Africa Time)").fill("2027-02-20T11:00");
  await page.getByLabel("Venue").fill("Example Hall");
  await page.getByLabel("City").fill("Calabar");
  await page.getByLabel("Expected audience size").fill("120");
  await page.getByLabel("Budget range").fill("To discuss");
  if (kind === "speaking") {
    await page.getByLabel("Speaking topic").fill("Leadership");
    await page.getByLabel("Audience profile").fill("Professionals");
  }
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Your name").fill("Ada Obi");
  await page.getByLabel("Email", { exact: true }).fill("ada@example.test");
}

for (const kind of ["compere", "speaking"] as const) {
  test(`${kind} form returns a generic enquiry reference`, async ({ page }) => {
    await fillEvent(page, kind);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);
    await page.getByRole("button", { name: `Send ${kind} request` }).click();
    await expect(page.getByRole("heading", { name: "Your request is in" })).toBeVisible();
    await expect(page.getByText(/EN-[2-9A-HJKMNP-TV-Z]{5}/)).toBeVisible();
    await expect(page.getByText("Demo content")).toBeVisible();
    await expect(page.getByText(/Conflict|Available|Tentative conflict/)).toHaveCount(0);
  });
}
