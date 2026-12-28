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
  await expect(page.locator(".intro-curtain")).toBeHidden();
  await ctx.close();
});

test("reduced motion: no curtain, no pinning, every section visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".intro-curtain")).toBeHidden();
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
