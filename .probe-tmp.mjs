import { chromium } from "@playwright/test";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
await p.goto("http://localhost:3000/", { waitUntil: "networkidle" });
await p.waitForTimeout(2500);
for (let i = 0; i < 20; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(120); }
await p.waitForTimeout(2000);
const sec = p.locator('section[aria-labelledby="work-title"]');
const box = await sec.boundingBox();
await p.mouse.wheel(0, box.y - 80); await p.waitForTimeout(2500);
console.log(await p.evaluate(() => [...document.querySelectorAll("[data-image-reveal]")].map(e => e.hasAttribute("data-in")).join(",")));
await p.screenshot({ path: process.argv[2] });
await b.close();
