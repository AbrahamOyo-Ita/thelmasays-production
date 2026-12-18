import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Integration and concurrency suites against a real Postgres 17 cluster with all migrations (D-019). */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/integration/empty.ts", import.meta.url)),
    },
  },
  test: {
    include: ["tests/integration/**/*.test.ts", "tests/concurrency/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/integration/global-setup.mjs"],
    setupFiles: ["tests/integration/setup.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
