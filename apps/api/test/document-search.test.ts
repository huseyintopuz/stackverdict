import assert from "node:assert/strict";
import { test } from "node:test";
import { EmbeddingError } from "@stackverdict/documents";
import type { LLMProvider, LLMTool, StreamChatInput } from "@stackverdict/llm";
import { DOCUMENT_KEY_HEADER, DOCUMENT_TOOL_NAME, MAX_FALLBACK_PASSAGES, MAX_PASSAGES } from "../src/constants.js";
import { createApp } from "../src/create-app.js";
import { createDocumentTool } from "../src/document-tool.js";
import { toOwnerHash } from "../src/owner-hash.js";
import { createDeps, createDocumentDeps, createFakeStore, type FakeStore } from "./fake-deps.js";

const KEY = "a".repeat(43);
const signal = AbortSignal.timeout(5_000);
const ownerOf = (key: string): string => toOwnerHash(key) ?? assert.fail("valid key expected");

async function addDocument(store: FakeStore, key: string, title: string, contents: string[]): Promise<void> {
  const chunks = contents.map((content, ordinal) => ({ ordinal, page: ordinal + 1, content, embedding: [] }));
  await store.save({ ownerHash: ownerOf(key), title, mimeType: "text/plain", expiresAt: new Date(), chunks });
}

/** Asks one question and returns what the provider was given. */
async function askWith(store: FakeStore, key?: string): Promise<StreamChatInput> {
  let seen: StreamChatInput | undefined;
  const llm: LLMProvider = {
    name: "spy",
    async *streamChat(input) {
      seen = input;
      yield { type: "text", delta: "ok" };
    },
  };
  const res = await createApp(createDeps(createDocumentDeps(store), llm)).request("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { [DOCUMENT_KEY_HEADER]: key } : {}) },
    body: JSON.stringify({ messages: [{ role: "user", content: "hi" }] }),
  });
  await res.text();
  return seen ?? assert.fail("the provider was not called");
}

const documentTool = ({ tools }: StreamChatInput): LLMTool | undefined => tools?.find((t) => t.name === DOCUMENT_TOOL_NAME);

test("only a visitor with documents gets the search tool and its instructions", async () => {
  const store = createFakeStore();
  await addDocument(store, KEY, "policy.pdf", ["Refunds take 30 days."]);
  const mine = await askWith(store, KEY);
  assert.match(documentTool(mine)?.description ?? "", /policy\.pdf/);
  assert.match(mine.system ?? "", /uploaded documents/);

  for (const key of [undefined, "b".repeat(43), "malformed"]) {
    const other = await askWith(store, key);
    assert.equal(documentTool(other), undefined);
    assert.doesNotMatch(other.system ?? "", /uploaded documents/);
  }
});

test("passages keep their page, are split into sentences and come from the owner only", async () => {
  const store = createFakeStore();
  await addDocument(store, KEY, "policy.pdf", ["Refunds take 30 days. Shipping is free.\nNo cash."]);
  await addDocument(store, "b".repeat(43), "other.pdf", ["Someone else's text."]);
  const tool = createDocumentTool(createDocumentDeps(store), ownerOf(KEY), ["policy.pdf"]);
  const passages = await tool.run({ queries: ["refund", "shipping"] }, signal);
  assert.ok(typeof passages !== "string");
  assert.equal(passages.length, 1, "a chunk found by two queries is sent once");
  assert.equal(passages[0]?.page, 1);
  assert.deepEqual(passages[0]?.pieces, ["Refunds take 30 days. ", "Shipping is free.\n", "No cash."]);
});

test("a sentence wrapped by a PDF stays whole, and joined pieces give back the text", async () => {
  const lines = ["Cancellation", "The guest gets a similar", "villa. Up to 4.000 lira is paid. Above that", "Finance decides.", "", "1. Call the owner"];
  const store = createFakeStore();
  await addDocument(store, KEY, "policy.pdf", [lines.join("\n")]);
  const passages = await createDocumentTool(createDocumentDeps(store), ownerOf(KEY), []).run({ queries: ["villa"] }, signal);
  const pieces = typeof passages === "string" ? [] : (passages[0]?.pieces ?? []);
  assert.equal(pieces.join(""), lines.join("\n"));
  assert.ok(pieces.includes("The guest gets a similar\nvilla. "));
  assert.ok(pieces.includes("Cancellation\n"));
  assert.ok(pieces.every((piece) => piece.trim()));
});

test("the number of passages is capped, and bad input is refused", async () => {
  const deps = createDocumentDeps(createFakeStore());
  const hit = (id: string) => ({ chunkId: id, title: "t", page: 1, content: "x" });
  deps.store.search = async (_owner, queries) => queries.map((_, q) => [0, 1, 2, 3].map((i) => hit(`${q}-${i}`)));
  const tool = createDocumentTool(deps, "owner", []);
  const passages = await tool.run({ queries: ["a", "b", "c"] }, signal);
  assert.ok(typeof passages !== "string");
  assert.equal(passages.length, MAX_PASSAGES);
  assert.deepEqual(passages.slice(0, 3).map((p) => p.id), ["0-0", "1-0", "2-0"]);
  await assert.rejects(tool.run({ queries: [] }, signal), /Invalid input/);
  await assert.rejects(tool.run({ queries: ["a", "b", "c", "d"] }, signal), /Invalid input/);
});

test("search failures tell the model nothing private", async (t) => {
  t.mock.method(console, "error", () => {});
  const deps = createDocumentDeps(createFakeStore());
  const tool = createDocumentTool(deps, "owner", []);
  deps.store.search = async () => Promise.reject(new Error("Failed query, params: SECRET"));
  await assert.rejects(tool.run({ queries: ["a"] }, signal), { message: "Document search failed." });
});

test("with the embedding limit used up, small documents are sent whole and large ones are not", async () => {
  const busy = async (): Promise<never> => Promise.reject(new EmbeddingError("HTTP 429", true));
  const embedder = { name: "busy", embedDocuments: busy, embedQueries: busy };
  const run = async (chunkCount: number) => {
    const store = createFakeStore();
    await addDocument(store, KEY, "policy.pdf", Array(chunkCount).fill("Text."));
    return createDocumentTool({ store, embedder }, ownerOf(KEY), []).run({ queries: ["a"] }, signal);
  };
  assert.equal((await run(MAX_FALLBACK_PASSAGES)).length, MAX_FALLBACK_PASSAGES);
  await assert.rejects(run(MAX_FALLBACK_PASSAGES + 1), /try again in a minute/);
});
