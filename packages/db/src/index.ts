import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema.js";

export * from "./schema.js";
export { createDocumentStore, type DocumentHit, type DocumentStore, type DocumentSummary, type NewDocument } from "./document-store.js";
export { saveEvalResults, type NewEvalResult } from "./eval-store.js";
export { schema };

export type Db = PostgresJsDatabase<typeof schema> & { $client: Sql };

export function createDb(url = process.env.DATABASE_URL): Db {
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max: 10, connect_timeout: 10, idle_timeout: 20 });
  return drizzle(client, { schema });
}
