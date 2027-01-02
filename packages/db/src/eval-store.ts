import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema.js";

const { evalResults } = schema;

export type NewEvalResult = typeof evalResults.$inferInsert;

/** Keeps every graded answer of an eval run, so runs can be compared with SQL later. */
export async function saveEvalResults(db: PgDatabase<PgQueryResultHKT, typeof schema>, rows: NewEvalResult[]): Promise<void> {
  if (rows.length) await db.insert(evalResults).values(rows);
}
