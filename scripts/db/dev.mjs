// D-028: persistent local Postgres for reviewing the CMS without Supabase. Development only.
// Usage: pnpm db:dev   (keeps running; Ctrl+C to stop). Data lives in .data/pg and survives restarts.
// It applies any migration not applied yet, seeds a local owner, and prints the two lines for .env.local.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import pg from "pg";
import { migrationFiles, migrationsDir, testsDir } from "./cluster.mjs";

const root = resolve(import.meta.dirname, "../..");
const dir = join(root, ".data/pg");
const port = Number(process.env.DEV_DB_PORT ?? 54322);
const password = "local-dev-only";
const ownerEmail = "owner@thelmasays.local";

const fresh = !existsSync(join(dir, "PG_VERSION"));
mkdirSync(dir, { recursive: true });
const server = new EmbeddedPostgres({
  databaseDir: dir,
  user: "postgres",
  password,
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "timezone=UTC"],
  onLog: () => {},
});
if (fresh) await server.initialise();
await server.start();
if (fresh) await server.createDatabase("app");

const url = `postgres://postgres:${password}@127.0.0.1:${port}/app`;
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("create table if not exists public._dev_migrations (file text primary key, applied_at timestamptz not null default now())");
  if (fresh) await client.query(readFileSync(join(testsDir, "_shim/supabase.sql"), "utf8"));
  const done = new Set((await client.query("select file from public._dev_migrations")).rows.map((r) => r.file));
  for (const file of migrationFiles()) {
    if (done.has(file)) continue;
    await client.query("begin");
    try {
      await client.query(readFileSync(join(migrationsDir, file), "utf8"));
      await client.query("insert into public._dev_migrations (file) values ($1)", [file]);
      await client.query("commit");
      console.log(`applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw new Error(`Migration ${file} failed: ${error.message}`);
    }
  }
  // The dev sign-in looks the owner up by email as service_role.
  await client.query("grant usage on schema auth to service_role; grant select on auth.users to service_role");
  const { rows } = await client.query("select id from auth.users where email = $1", [ownerEmail]);
  let ownerId = rows[0]?.id;
  if (!ownerId) {
    ownerId = (await client.query("select tests.create_user($1, 'Thelma Benson') as id", [ownerEmail])).rows[0].id;
    await client.query("select tests.grant_role($1, 'owner')", [ownerId]);
    console.log(`seeded local owner ${ownerEmail}`);
  }
} finally {
  await client.end();
}

console.log("\nLocal CMS database is running. Add these to .env.local, then restart `pnpm dev`:\n");
console.log(`DATABASE_URL=${url}`);
console.log(`DEV_ACTOR_EMAIL=${ownerEmail}\n`);
console.log("Press Ctrl+C to stop.");

const stop = async () => {
  await server.stop().catch(() => {});
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
