import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

type DB = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { db?: DB };

/** Lazily created so importing this module never needs env vars (e.g. at build time). */
export function getDb(): DB {
  globalForDb.db ??= drizzle({
    client: postgres(env().DATABASE_URL, { max: 5, prepare: false }),
    schema,
  });
  return globalForDb.db;
}

export { schema };
