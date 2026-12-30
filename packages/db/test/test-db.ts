import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../src/schema.js";

export interface TestDb {
  client: PGlite;
  db: PgliteDatabase<typeof schema>;
}

/** Embedded Postgres with pgvector and every migration applied: no Docker, so it also runs in CI. */
export async function createTestDb(): Promise<TestDb> {
  const client = new PGlite({ extensions: { vector } });
  const db = drizzle(client, { schema });
  await client.exec(await readFile(new URL("../../../docker/init.sql", import.meta.url), "utf8"));
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  return { client, db };
}
