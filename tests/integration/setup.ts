import { afterAll, inject } from "vitest";
import { closePool } from "@/lib/db/server";
import { closeAdmin } from "./helpers";

declare module "vitest" {
  export interface ProvidedContext {
    dbUrl: string;
  }
}

process.env.DATABASE_URL = inject("dbUrl");
process.env.DATABASE_POOL_MAX = "60";

afterAll(async () => {
  await closePool();
  await closeAdmin();
});
