import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Server modules are tested as plain functions; the guard only matters inside a client bundle.
      "server-only": fileURLToPath(new URL("./tests/integration/empty.ts", import.meta.url)),
    },
  },
  test: { include: ["tests/unit/**/*.test.ts", "scripts/**/*.test.mjs"], environment: "node" },
});
