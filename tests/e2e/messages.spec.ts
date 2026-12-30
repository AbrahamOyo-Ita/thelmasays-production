import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// A 1 x 1 PNG: the chat resizes photos in the browser, so it needs a real image.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("D-078: the contact page builds WhatsApp and email messages from the form", async ({ page }) => {
  await page.goto("/contact");
  const form = page.getByRole("form", { name: "Message the team" });
  await form.getByText("Cleaning", { exact: true }).click();
  await form.getByLabel("Your name").fill("Ada Obi");
  await form.getByLabel("Email", { exact: true }).fill("ada@example.com");
  await form.getByLabel("Your message").fill("Deep clean on Saturday.");
  const wa = await page.getByRole("link", { name: "WhatsApp", exact: true }).getAttribute("href");
  expect(decodeURIComponent(wa!)).toBe("https://wa.me/2347069392732?text=Hello ThelmaSays, I need help with: Cleaning.\n\nDeep clean on Saturday.\n\nName: Ada Obi\nEmail: ada@example.com");
  const mail = await page.getByRole("link", { name: "Email", exact: true }).getAttribute("href");
  expect(mail).toContain("mailto:thelmasaysproductions@gmail.com?subject=Cleaning%20enquiry%20from%20Ada%20Obi&body=");
  await expect(page.getByRole("link", { name: "+234 706 939 2732" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("D-078: the form explains what is missing before a chat starts", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Start the chat" }).click();
  await expect(page.getByText("Choose what you need help with.")).toBeVisible();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(page.getByText("Tell us what you need.")).toBeVisible();
});

test("D-078: a visitor starts a chat, sends a message and a photo, and the team sees and answers it", async ({ page, browser }) => {
  const name = `Chioma ${Date.now().toString(36)}`;
  await page.goto("/contact?topic=coaching");
  await expect(page.getByRole("radio", { name: "Coaching" })).toBeChecked();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Phone or WhatsApp").fill("0803 123 4567");
  await page.getByLabel("Your message").fill("I would like a coaching session in January.");
  await page.getByRole("button", { name: "Start the chat" }).click();

  await expect(page).toHaveURL(/\/chat$/);
  const log = page.getByRole("log", { name: "Messages" });
  await expect(log.getByText("I would like a coaching session in January.")).toBeVisible();
  await expect(log.getByText(/a person replies right here/)).toBeVisible();
  await expect(page.getByText(/MS-[2-9A-Z]{5}/)).toBeVisible();

  await page.getByLabel("Message", { exact: true }).fill("Weekday evenings suit me best.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(log.getByText("Weekday evenings suit me best.")).toBeVisible();
  await expect(log.getByRole("img", { name: "Delivered" }).last()).toBeVisible();

  await page.locator('input[type="file"][accept^="image"]').setInputFiles({ name: "room.png", mimeType: "image/png", buffer: PNG });
  await expect(log.getByRole("img", { name: "Photo" })).toBeVisible();
  // The first message, the text and the photo: all delivered, none read yet.
  await expect(log.getByRole("img", { name: "Delivered" })).toHaveCount(3);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // The team: the chat is in Messages, opens, and a reply reaches the visitor's page without a reload.
  const staff = await browser.newPage();
  await staff.goto("/admin/messages");
  await staff.getByRole("link", { name: new RegExp(name) }).click();
  await expect(staff.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(staff.getByRole("log", { name: "Messages" }).getByRole("img", { name: "Photo" })).toBeVisible();
  await staff.getByLabel("Message", { exact: true }).fill("Thank you. Tuesday at 6:00 PM works.");
  await staff.getByRole("button", { name: "Send message" }).click();
  await expect(log.getByText("Thank you. Tuesday at 6:00 PM works.")).toBeVisible({ timeout: 10_000 });
  // The visitor read it, so the team's tick turns to read.
  await expect(staff.getByRole("log", { name: "Messages" }).getByRole("img", { name: "Read" }).last()).toBeVisible({ timeout: 10_000 });
  await staff.getByRole("button", { name: "Mark done" }).click();
  await expect(staff.getByRole("button", { name: "Reopen" })).toBeVisible();
  await staff.close();
});

test("D-078: without a chat on this device, /chat says how to start one", async ({ page }) => {
  await page.goto("/chat");
  await expect(page.getByRole("heading", { name: "No chat is open on this device" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start a chat" })).toHaveAttribute("href", "/contact");
});

test("D-078: Messages is second in the admin navigation, with a waiting count", async ({ page, isMobile }) => {
  await page.goto("/admin/messages");
  await expect(page.getByRole("heading", { level: 1, name: "Messages" })).toBeVisible();
  await expect(page.getByText("Demo content")).toBeVisible();
  if (isMobile) {
    // D-080: four sections in the capsule, and Messages as its own speech bubble with the waiting count inside.
    const nav = page.getByRole("navigation", { name: "Admin tabs" });
    const names = await nav.getByRole("link").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? e.textContent?.trim()));
    expect(names.slice(0, 4)).toEqual(["Home", "Inbox", "Calendar", "More"]);
    expect(names[4]).toMatch(/^Messages, \d+ waiting$/);
    await expect(nav.getByRole("link", { name: /^Messages/ })).toHaveAttribute("aria-current", "page");
  } else {
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link").nth(1)).toHaveAccessibleName(/^Messages/);
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
