import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = (dir, env = {}) => {
  try {
    execFileSync("node", ["scripts/check-client-secrets.mjs", dir], { env: { ...process.env, ...env }, stdio: "pipe" });
    return 0;
  } catch (e) {
    return e.status;
  }
};

describe("check-client-secrets", () => {
  it("fails when a planted secret value is in a bundle", () => {
    const dir = mkdtempSync(join(tmpdir(), "bundle-"));
    writeFileSync(join(dir, "chunk.js"), 'const k="planted-secret-value-123456";');
    expect(run(dir, { VAPID_PRIVATE_KEY: "planted-secret-value-123456" })).toBe(1);
  });
  it("fails on a Paystack secret key pattern", () => {
    const dir = mkdtempSync(join(tmpdir(), "bundle-"));
    writeFileSync(join(dir, "chunk.js"), 'x="sk_test_abcdefghijklmnopqrstuvwxyz0123"');
    expect(run(dir)).toBe(1);
  });
  it("passes on a clean bundle", () => {
    const dir = mkdtempSync(join(tmpdir(), "bundle-"));
    writeFileSync(join(dir, "chunk.js"), "console.log('hello')");
    expect(run(dir)).toBe(0);
  });
});
