import "server-only";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { DomainError, fromDatabaseError } from "./errors";

/**
 * D-021: domain services run each mutation in one Postgres transaction.
 * Users run as the `authenticated` role with their JWT claims, so RLS applies exactly as through PostgREST.
 * Webhooks, cron and public forms run as `service_role`.
 */
export type Actor =
  | { kind: "service" }
  | { kind: "anon" }
  | { kind: "user"; userId: string; email?: string; aal: "aal1" | "aal2" };

export type Tx = pg.PoolClient;

let pool: pg.Pool | undefined;

export function databaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function getPool(): pg.Pool {
  if (!process.env.DATABASE_URL) {
    throw new DomainError("SERVICE_UNAVAILABLE", "This service is not connected yet. Try again later.");
  }
  pool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    // Bigint money must never become a float: parse int8 as string and convert explicitly.
    types: { getTypeParser: (oid, format) => (oid === 20 ? (v: string) => v : pg.types.getTypeParser(oid, format)) },
  });
  return pool;
}

function claimsFor(actor: Actor): { role: string; claims: Record<string, unknown> } {
  switch (actor.kind) {
    case "service":
      return { role: "service_role", claims: { role: "service_role" } };
    case "anon":
      return { role: "anon", claims: { role: "anon" } };
    case "user":
      return { role: "authenticated", claims: { sub: actor.userId, role: "authenticated", aal: actor.aal, email: actor.email } };
  }
}

/** Run fn in one transaction as the given actor. Database errors become DomainErrors. */
export async function withTx<T>(actor: Actor, fn: (tx: Tx) => Promise<T>, opts: { requestId?: string } = {}): Promise<T> {
  const client = await getPool().connect();
  const { role, claims } = claimsFor(actor);
  try {
    await client.query("begin");
    await client.query(
      "select set_config('request.jwt.claims', $1, true), set_config('app.request_id', $2, true), set_config('app.correlation_id', $3, true)",
      [JSON.stringify(claims), opts.requestId ?? "", randomUUID()],
    );
    // Role names come from the fixed map above, never from input.
    await client.query(`set local role ${role}`);
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw fromDatabaseError(error);
  } finally {
    client.release();
  }
}

/** For tests and graceful shutdown. */
export async function closePool(): Promise<void> {
  await pool?.end();
  pool = undefined;
}

/** bigint columns arrive as strings (see type parser above). */
export function kobo(value: unknown): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "string" && /^-?\d+$/.test(value)) return BigInt(value);
  if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
  throw new Error("Expected an integer kobo amount");
}
