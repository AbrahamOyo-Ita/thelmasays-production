// Runs every supabase/tests/*.test.sql file against a fresh cluster and reports TAP results.
// Usage: node scripts/db/run-pgtap.mjs [filter]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { startCluster, testsDir } from "./cluster.mjs";

const filter = process.argv[2] ?? "";
const files = readdirSync(testsDir).filter((f) => f.endsWith(".test.sql") && f.includes(filter)).sort();
const started = Date.now();
const cluster = await startCluster({ log: (m) => process.env.DEBUG && console.log(m) });
let failed = 0;
let passed = 0;
try {
  for (const file of files) {
    const client = new pg.Client({ connectionString: cluster.url });
    await client.connect();
    const lines = [];
    try {
      const results = await client.query(readFileSync(join(testsDir, file), "utf8"));
      for (const r of [results].flat()) {
        for (const row of r.rows ?? []) {
          const value = Object.values(row)[0];
          if (typeof value === "string") lines.push(...value.split("\n"));
        }
      }
    } catch (error) {
      const sql = readFileSync(join(testsDir, file), "utf8");
      const at = error.position ? ` at line ${sql.slice(0, Number(error.position)).split("\n").length}` : "";
      lines.push(`not ok - ${file} crashed${at}: ${error.message}${error.detail ? ` (${error.detail})` : ""}${error.where ? ` [${error.where.split("\n")[0]}]` : ""}`);
      await client.query("rollback").catch(() => {});
    } finally {
      await client.end();
    }
    const bad = lines.filter((l) => /^not ok/.test(l) || /^# Looks like/.test(l));
    const good = lines.filter((l) => /^ok /.test(l)).length;
    passed += good;
    failed += bad.filter((l) => /^not ok/.test(l)).length + (bad.some((l) => /^# Looks like you planned/.test(l)) ? 1 : 0);
    console.log(`${bad.length ? "✗" : "✓"} ${file} (${good} ok)`);
    for (const line of lines) if (/^not ok|^#\s/.test(line) && bad.length) console.log(`    ${line}`);
  }
} finally {
  await cluster.stop();
}
console.log(`\npgTAP: ${passed} passed, ${failed} failed, ${files.length} files, ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exit(failed ? 1 : 0);
