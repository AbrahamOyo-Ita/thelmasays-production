// Test-only Postgres cluster (D-019): embedded Postgres 17, Supabase shim, migrations, pgTAP.
import EmbeddedPostgres from "embedded-postgres";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import pg from "pg";

const root = resolve(import.meta.dirname, "../..");
export const migrationsDir = join(root, "supabase/migrations");
export const testsDir = join(root, "supabase/tests");

export function migrationFiles() {
  return readdirSync(migrationsDir).filter((f) => /^\d{14}_[a-z0-9_]+\.sql$/.test(f)).sort();
}

/** Start a throwaway cluster with every migration applied. Returns a connection string and stop(). */
export async function startCluster({ port = 54329 + Math.floor(Math.random() * 400), pgtap = true, log = () => {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ts-pg-"));
  const password = "test-only";
  const server = new EmbeddedPostgres({
    databaseDir: dir,
    user: "postgres",
    password,
    port,
    persistent: false,
    // pnpm 10 can skip the native package's symlink install hook in CI.
    autoRehydrateSymlinks: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-c", "max_connections=120", "-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off", "-c", "timezone=UTC"],
    onLog: () => {},
    onError: (e) => log(String(e)),
  });
  await server.initialise();
  await server.start();
  await server.createDatabase("app");
  const url = `postgres://postgres:${password}@127.0.0.1:${port}/app`;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(readFileSync(join(testsDir, "_shim/supabase.sql"), "utf8"));
    for (const file of migrationFiles()) {
      log(`migrate ${file}`);
      try {
        await client.query(readFileSync(join(migrationsDir, file), "utf8"));
      } catch (error) {
        throw new Error(`Migration ${file} failed: ${error.message}${error.detail ? ` (${error.detail})` : ""}${error.position ? ` at ${error.position}` : ""}`);
      }
    }
    if (pgtap) await client.query(readFileSync(join(testsDir, "_vendor/pgtap.sql"), "utf8"));
  } finally {
    await client.end();
  }
  const stop = async () => {
    await server.stop().catch(() => {});
    // Windows can hold the files for a while after the server stops. A leftover temp folder must not fail the tests.
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (e) {
      console.warn(`Could not remove ${dir}: ${e.code}`);
    }
  };
  return { url, port, stop };
}
