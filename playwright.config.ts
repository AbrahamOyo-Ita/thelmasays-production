import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 45_000,
  fullyParallel: true,
  // Local machines time out under many parallel browsers; CI uses its own default. Override with PW_WORKERS.
  workers: process.env.CI ? undefined : Number(process.env.PW_WORKERS ?? 3),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // Axe must measure settled text colours, not a frame inside a fade reveal.
  use: { baseURL: process.env.BASE_URL ?? `http://localhost:${port}`, trace: "retain-on-failure", reducedMotion: "reduce" },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], channel: process.env.CI ? undefined : "chrome" } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, channel: process.env.CI ? undefined : "chrome" } },
  ],
  // Demo mode only, and never a server that is already running: it could be connected to the real database.
  webServer: process.env.BASE_URL ? undefined : { command: `pnpm start:demo -p ${port}`, port, reuseExistingServer: false, timeout: 60_000 },
});
