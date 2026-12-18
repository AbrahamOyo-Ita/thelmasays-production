import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Demo mode (no DATABASE_URL). Both projects share one server, so each works on its own enquiry.
const mine = (project: string) => (project === "mobile" ? "Demo customer: Tunde" : "Demo customer: Adaeze");

async function axe(page: import("@playwright/test").Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
}

test("CRM-004: enquiry list shows open work, overdue first, labelled as demo, axe clean", async ({ page }) => {
  const res = await page.goto("/admin/enquiries");
  expect(res?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(page.getByRole("heading", { level: 1, name: "Enquiries" })).toBeVisible();
  await expect(page.getByText("Demo content").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /^Open \d+$/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/Overdue by/).first()).toBeVisible();
  await axe(page);
});

test("CRM-004: status tabs, search and the overdue filter", async ({ page }) => {
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name: /^Won/ }).click();
  await expect(page).toHaveURL(/view=won/);
  await expect(page.getByRole("link", { name: "Demo customer: Demo Foods" })).toBeVisible();

  await page.goto("/admin/enquiries?view=all");
  await page.getByLabel("Search by reference or name").fill("CO-T6W2N");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("list", { name: "Enquiries" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Demo customer: Ife" })).toBeVisible();

  await page.goto("/admin/enquiries?q=nobody-matches-this");
  await expect(page.getByText("No enquiries match these filters.")).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/admin\/enquiries$/);
});

test("CRM-006: open an enquiry, take it, note it, close as lost with a reason, reopen", async ({ page }, info) => {
  const who = mine(info.project.name);
  await page.goto("/admin/enquiries");
  await page.getByRole("link", { name: who }).click();
  await expect(page.getByRole("heading", { level: 1, name: who })).toBeVisible();
  await axe(page);

  await page.getByRole("button", { name: "Assign to me" }).click();
  await expect(page.getByText("Owner saved.")).toBeVisible();

  await page.getByLabel("Add a note").fill("Called, no answer. Try again after 4:00 PM.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Called, no answer. Try again after 4:00 PM.")).toBeVisible();
  await expect(page.getByLabel("Add a note")).toHaveValue("");

  await page.getByRole("button", { name: "Mark as lost" }).click();
  const reason = page.getByLabel("What is the reason?");
  await expect(reason).toBeFocused();
  await reason.fill("Chose another provider");
  await page.getByRole("button", { name: "Mark as lost" }).click();
  await expect(page.getByText("Moved to Lost.")).toBeVisible();
  await expect(page.locator("p", { hasText: "Lost:" })).toContainText("Chose another provider");

  await page.getByRole("button", { name: "Start working on it" }).click();
  await page.getByLabel("Why are you reopening it?").fill("Customer called back");
  await page.getByRole("button", { name: "Start working on it" }).click();
  await expect(page.getByText("Moved to In progress.")).toBeVisible();
  await expect(page.getByText("Reason: Customer called back")).toBeVisible();
});

// The list's loading state streams first, so the HTTP status stays 200; the page itself must say not found.
test("unknown or malformed enquiry ids show the admin not-found screen", async ({ page }) => {
  for (const path of ["/admin/enquiries/not-a-uuid", "/admin/enquiries/00000000-0000-4000-8000-00000000ffff"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "We could not find that" })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  }
});

test("More tab reaches Enquiries on phones", async ({ page }) => {
  await page.goto("/admin/more");
  await page.getByRole("main").getByRole("link", { name: /Enquiries/ }).click();
  await expect(page).toHaveURL(/\/admin\/enquiries/);
});
