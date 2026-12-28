import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Third-party video scripts can hang on slow networks and hold back the load event. Our pages, not YouTube, are under test.
const blockVideo = (ctx: import("@playwright/test").BrowserContext) =>
  ctx.route(/youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com/, (route) => route.abort());
test.beforeEach(async ({ context }) => {
  await blockVideo(context);
});

const publicPages = ["/", "/about", "/work-with-thelma", "/services", "/services/crystal-clean", "/services/crystal-clean/request", "/contact", "/herhaven", "/design"];

for (const path of publicPages) {
  test(`axe clean and one H1: ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    // YouTube's player is third-party markup we cannot change; our iframe itself carries a title.
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .exclude('iframe[src*="youtube"]')
      .analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })), null, 2)).toEqual([]);
  });
}

test("hero headline is in server HTML and visible without JavaScript", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  await blockVideo(ctx);
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Thelma Benson");
  await ctx.close();
});

test("reduced motion: no pinning, every section visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".pin-spacer")).toHaveCount(0);
  for (const id of ["biz-title", "work-title", "stats-title", "voices-title", "insights-title"]) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
});

test("every demo number and testimonial block carries a Demo content label", async ({ page }) => {
  await page.goto("/");
  // Featured work holds a real broadcast now, so it carries no demo label.
  for (const id of ["stats-title", "voices-title", "proof-title"]) {
    const section = page.locator(`section[aria-labelledby="${id}"]`);
    await expect(section.getByText("Demo content")).toBeVisible();
  }
});

test("robots disallows admin and design; sitemap lists public pages", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toContain("Disallow: /design");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/work-with-thelma");
  expect(sitemap).not.toContain("/admin");
});

test("JSON-LD: Person on about, Service on hub, LocalBusiness on Crystal Clean", async ({ page }) => {
  const types = async (path: string) => {
    await page.goto(path);
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    return blocks.flatMap((b) => [JSON.parse(b)].flat()).map((x: { "@type": string }) => x["@type"]);
  };
  expect(await types("/about")).toEqual(expect.arrayContaining(["Person", "Organization", "WebSite", "BreadcrumbList"]));
  expect((await types("/work-with-thelma")).filter((t) => t === "Service")).toHaveLength(4);
  expect(await types("/services/crystal-clean")).toContain("HouseCleaningService");
});

test("guest status page requires the token", async ({ request }) => {
  expect((await request.get("/r/CC-7K3Q9")).status()).toBe(404);
  expect((await request.get("/r/CC-7K3Q9?t=demo")).status()).toBe(200);
  expect((await request.get(`/r/CC-7K3Q9?t=${"a".repeat(43)}`)).status()).toBe(404);
});

for (const [w, h] of [[360, 640], [390, 844], [1280, 720], [1440, 900], [1920, 1080]] as const) {
  test(`hero fits the first viewport at ${w}x${h}: text, buttons and portrait visible without scrolling`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    await blockVideo(ctx);
    const page = await ctx.newPage();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const r = await page.evaluate(() => {
      const b = (el: Element) => el.getBoundingClientRect();
      const links = [...document.querySelectorAll(".hero a")].map((a) => b(a).bottom);
      const media = b(document.querySelector(".hero-portrait")!);
      return { vh: innerHeight, btn: Math.max(...links), mediaTop: media.top, mediaBottom: media.bottom, mediaH: media.height, h1Lines: Math.round(b(document.querySelector("#hero-title")!).height) };
    });
    expect(r.btn).toBeLessThanOrEqual(r.vh);
    expect(r.mediaBottom).toBeLessThanOrEqual(r.vh + 1);
    expect(r.mediaH).toBeGreaterThanOrEqual(100);
    await ctx.close();
  });
}

test("pill nav marks the current page and the phone menu opens and closes", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/herhaven");
  const primary = page.getByRole("navigation", { name: "Primary" });
  await expect(primary.getByRole("link", { name: "HerHaven" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".nav-thumb")).toHaveCSS("opacity", "1");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("navigation", { name: "Mobile" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link", { name: "Get in touch" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "About" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
});

test("HerHaven shows how applying works as four steps in order", async ({ page }) => {
  await page.goto("/herhaven");
  const how = page.locator("section", { has: page.locator("#how-title") });
  await expect(how.getByRole("heading", { level: 2 })).toHaveText("How applying works");
  const steps = how.getByRole("listitem");
  await expect(steps).toHaveCount(4);
  await expect(steps.nth(0)).toContainText("Apply");
  await expect(steps.nth(3)).toContainText("Begin");
  await expect(how.getByRole("link", { name: "See open programmes" })).toHaveAttribute("href", "#open-title");
});

test("every business card has one button that opens a working page, and no unapproved price", async ({ page, request }) => {
  await page.goto("/");
  const cards = page.getByRole("list", { name: "Businesses" }).getByRole("listitem");
  await expect(cards).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    const link = cards.nth(i).getByRole("link");
    await expect(link).toHaveCount(1);
    const href = await link.getAttribute("href");
    expect(href, `card ${i}`).toMatch(/^\/[a-z]/);
    expect((await request.get(href!)).ok(), href!).toBe(true);
  }
  await expect(page.getByRole("list", { name: "Businesses" }).getByText("Request a quote")).toHaveCount(0);
});

test("proof marquee names never overlap where the two copies meet", async ({ page }) => {
  // The suite runs with reduced motion (settled colours for axe); this test is about the motion itself.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const gap = await page.evaluate(() => {
    const [a, b] = document.querySelectorAll(".marquee-track");
    const last = a!.lastElementChild!.getBoundingClientRect();
    const first = b!.firstElementChild!.getBoundingClientRect();
    return first.left - last.right;
  });
  expect(gap).toBeGreaterThan(16);
});

test("footer leads to the contact page and lists the policies", async ({ page }) => {
  await page.goto("/about");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Start a conversation" })).toHaveAttribute("href", "/contact");
  await expect(footer.getByRole("list", { name: "Policies" }).getByRole("link")).toHaveCount(3);
  await expect(footer.getByLabel("Email address")).toBeVisible();
});

test("home sections still appear when the page scripts never load", async ({ page }) => {
  await page.route("**/_next/**/*.js*", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("#intro-title")).toHaveCSS("opacity", "1", { timeout: 10_000 });
  const hidden = await page.locator("main [data-reveal]").evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity === "0").length);
  expect(hidden).toBe(0);
});

test("HerHaven wheel rolls, can be paused, and stands still with reduced motion", async ({ page }) => {
  // The suite runs with reduced motion (settled colours for axe); this test is about the motion itself.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/herhaven");
  await expect(page.getByRole("list", { name: "What HerHaven offers" }).getByRole("listitem").first()).toHaveText("Mentorship programmes");
  const focus = page.locator(".cue-wheel-item.is-focus .cue-wheel-label");
  const first = await focus.getAttribute("data-label");
  await page.mouse.move(2, 2);
  await expect.poll(() => focus.getAttribute("data-label"), { timeout: 6000 }).not.toBe(first);
  const pause = page.getByRole("button", { name: "Pause the list" });
  await pause.click();
  await expect(page.getByRole("button", { name: "Play the list" })).toHaveAttribute("aria-pressed", "true");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.getByRole("button", { name: "Pause the list" })).toHaveCount(0);
  const still = await focus.getAttribute("data-label");
  await page.waitForTimeout(3000);
  await expect(focus).toHaveAttribute("data-label", still!);
});

test("Work with Thelma: hero, service cards and footer card share one width, and the hero links jump to each service", async ({ page }) => {
  await page.goto("/work-with-thelma");
  const edges = await page.evaluate(() =>
    [".page-stage", "[data-stack-card]", ".footer-cta"].map((sel) => {
      const r = document.querySelector(sel)!.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.right)];
    }),
  );
  expect(edges[1]).toEqual(edges[0]);
  expect(edges[2]).toEqual(edges[0]);
  await page.getByRole("list", { name: "Ways to work with her" }).getByRole("link", { name: "Compere" }).click();
  await expect(page).toHaveURL(/#compere$/);
});

test("About opens on her name, statement and portrait in one screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 781 });
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/The woman behind the word/);
  const bottom = await page.getByText("Entrepreneur, speaker and host in Calabar").evaluate((el) => el.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(781);
  await expect(page.getByRole("link", { name: "Request the press kit" })).toBeInViewport();
});
