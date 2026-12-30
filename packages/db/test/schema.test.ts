import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { cosineDistance, eq, sql } from "drizzle-orm";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { chunks, documents, EMBEDDING_DIMENSIONS } from "../src/schema.js";

/** Embedded Postgres with pgvector: no Docker, so this also runs in CI. */
const client = new PGlite({ extensions: { vector } });
const db: PgliteDatabase = drizzle(client);
const expiresAt = new Date(Date.now() + 60_000);

/** A unit vector `angle` radians away from `embed(0)`. */
const embed = (angle: number): number[] =>
  Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => (i === 0 ? Math.cos(angle) : i === 1 ? Math.sin(angle) : 0));

async function addDocument(ownerHash: string, angles: number[]): Promise<string> {
  const [doc] = await db.insert(documents).values({ ownerHash, title: ownerHash, expiresAt }).returning();
  assert.ok(doc);
  await db.insert(chunks).values(
    angles.map((angle, ordinal) => ({ documentId: doc.id, ordinal, page: 1, content: `${ownerHash} ${ordinal}`, embedding: embed(angle) })),
  );
  return doc.id;
}

before(async () => {
  await client.exec(await readFile(new URL("../../../docker/init.sql", import.meta.url), "utf8"));
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
});
after(() => client.close());

test("a vector of another size is refused", async () => {
  const id = await addDocument("size", [0]);
  const wrong = db.insert(chunks).values({ documentId: id, ordinal: 1, content: "x", embedding: [1, 2, 3] });
  await assert.rejects(async () => wrong, (err: Error) => /expected 1024 dimensions/.test(String(err.cause)));
});

test("a document needs an owner and an expiry time", async () => {
  await assert.rejects(client.query("INSERT INTO documents (title, expires_at) VALUES ('x', now())"), /owner_hash/);
  await assert.rejects(client.query("INSERT INTO documents (title, owner_hash) VALUES ('x', 'o')"), /expires_at/);
});

test("deleting a document deletes its chunks", async () => {
  const id = await addDocument("gone", [0, 1]);
  await db.delete(documents).where(eq(documents.id, id));
  assert.equal(await db.$count(chunks, eq(chunks.documentId, id)), 0);
});

/** ADR 0006: other visitors' closer chunks must not push out the owner's own. */
test("iterative scan finds the owner's chunks behind many closer ones", async () => {
  await addDocument("others", Array.from({ length: 400 }, (_, i) => i / 10_000));
  await addDocument("mine", [1, 1.1, 1.2]);

  const search = (mode: "off" | "strict_order"): Promise<string[]> =>
    db.transaction(async (tx) => {
      // Forces the vector index, which Postgres would pick by itself only on a larger table.
      await tx.execute(sql`SELECT set_config('enable_seqscan', 'off', true), set_config('enable_sort', 'off', true)`);
      await tx.execute(sql`SELECT set_config('hnsw.iterative_scan', ${mode}, true)`);
      const rows = await tx
        .select({ content: chunks.content })
        .from(chunks)
        .innerJoin(documents, eq(chunks.documentId, documents.id))
        .where(eq(documents.ownerHash, "mine"))
        .orderBy(cosineDistance(chunks.embedding, embed(0)))
        .limit(3);
      return rows.map((row) => row.content);
    });

  assert.deepEqual(await search("off"), []);
  assert.deepEqual(await search("strict_order"), ["mine 0", "mine 1", "mine 2"]);
});
