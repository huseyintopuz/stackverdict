import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createDocumentStore, type NewDocument } from "../src/document-store.js";
import { chunks, documents, EMBEDDING_DIMENSIONS } from "../src/schema.js";
import { createTestDb } from "./test-db.js";

const { client, db } = await createTestDb();
const store = createDocumentStore(db);
after(() => client.close());

const embedding = new Array<number>(EMBEDDING_DIMENSIONS).fill(0.1);
const makeDocument = (ownerHash: string, title: string, lifetimeMs = 60_000): NewDocument => ({
  ownerHash,
  title,
  mimeType: "text/plain",
  expiresAt: new Date(Date.now() + lifetimeMs),
  chunks: [{ ordinal: 0, page: null, content: "text", embedding }],
});

test("an owner sees and deletes only their own documents", async () => {
  const mine = await store.save(makeDocument("me", "mine"));
  await store.save(makeDocument("other", "theirs"));
  assert.deepEqual((await store.list("me")).map((d) => d.title), ["mine"]);
  assert.ok(!("ownerHash" in mine));
  assert.equal(await store.remove("other", mine.id), false);
  assert.equal(await store.remove("me", mine.id), true);
  assert.deepEqual(await store.list("me"), []);
  assert.equal((await store.list("other")).length, 1);
});

test("expired documents are hidden at once and deleted with their chunks later", async () => {
  await db.delete(documents);
  await store.save(makeDocument("me", "old", -1));
  await store.save(makeDocument("me", "new"));
  assert.deepEqual((await store.list("me")).map((d) => d.title), ["new"]);
  assert.equal(await db.$count(documents), 2);
  await store.deleteExpired();
  assert.equal(await db.$count(documents), 1);
  assert.equal(await db.$count(chunks), 1);
});

test("nothing is saved when one chunk is invalid", async () => {
  const broken = { ...makeDocument("half", "broken"), chunks: [{ ordinal: 0, page: 1, content: "x", embedding: [1] }] };
  await assert.rejects(store.save(broken));
  assert.deepEqual(await store.list("half"), []);
});
