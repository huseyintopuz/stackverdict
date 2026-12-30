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

test("search returns the owner's closest chunks per query, never another owner's or expired ones", async () => {
  const axis = (i: number): number[] => Array.from({ length: EMBEDDING_DIMENSIONS }, (_, at) => (at === i ? 1 : 0));
  const withChunks = (document: NewDocument, axes: number[]): NewDocument => ({
    ...document,
    chunks: axes.map((i, ordinal) => ({ ordinal, page: i + 1, content: `axis ${i}`, embedding: axis(i) })),
  });
  await store.save(withChunks(makeDocument("reader", "mine"), [0, 1, 2]));
  await store.save(withChunks(makeDocument("stranger", "theirs"), [0, 1]));
  await store.save(withChunks(makeDocument("reader", "old", -1), [0, 1]));
  const [first, second] = await store.search("reader", [axis(1), axis(2)], 1);
  assert.deepEqual(first?.map(({ title, page, content }) => ({ title, page, content })), [{ title: "mine", page: 2, content: "axis 1" }]);
  assert.deepEqual(second?.map((hit) => hit.page), [3]);
  assert.equal((await store.search("reader", [axis(0)], 10))[0]?.length, 3);
  assert.deepEqual((await store.listChunks("reader", 2)).map((hit) => hit.content), ["axis 0", "axis 1"]);
  assert.equal((await store.listChunks("reader", 10)).length, 3);
  assert.deepEqual(await store.search("nobody", [axis(0)], 10), [[]]);
});

test("nothing is saved when one chunk is invalid", async () => {
  const broken = { ...makeDocument("half", "broken"), chunks: [{ ordinal: 0, page: 1, content: "x", embedding: [1] }] };
  await assert.rejects(store.save(broken));
  assert.deepEqual(await store.list("half"), []);
});
