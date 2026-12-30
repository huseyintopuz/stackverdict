import assert from "node:assert/strict";
import { test } from "node:test";
import { CHUNK_CHARS, MAX_DOCUMENT_CHARS, MAX_DOCUMENT_PAGES } from "../src/constants.js";
import { chunkPages, createEmbedder, detectType, DocumentError, EmbeddingError, extractPages } from "../src/index.js";
import { makePdf } from "./make-pdf.js";

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const withCode = (code: string) => (err: unknown) => err instanceof DocumentError && err.code === code;

test("PDF: text comes out page by page, and the input stays usable", async () => {
  const file = makePdf(["First page", "", "Third page"]);
  assert.equal(detectType(file), "application/pdf");
  assert.deepEqual(await extractPages(file, "application/pdf"), [
    { page: 1, text: "First page" },
    { page: 3, text: "Third page" },
  ]);
  assert.ok(file.length > 0);
});

test("the type comes from the content; other files are refused", () => {
  assert.equal(detectType(bytes("çalışma notları")), "text/plain");
  assert.throws(() => detectType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff])), withCode("unsupported_type"));
  assert.throws(() => detectType(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00])), withCode("unsupported_type"));
});

test("unusable documents get their own error", async () => {
  const read = (file: Uint8Array) => extractPages(file, detectType(file));
  await assert.rejects(read(makePdf(["", ""])), withCode("no_text"));
  await assert.rejects(read(bytes("  \n ")), withCode("no_text"));
  await assert.rejects(read(bytes("%PDF-1.4 broken")), withCode("unreadable"));
  await assert.rejects(read(makePdf(Array(MAX_DOCUMENT_PAGES + 1).fill("x"))), withCode("too_long"));
  await assert.rejects(read(bytes("a".repeat(MAX_DOCUMENT_CHARS + 1))), withCode("too_long"));
});

test("chunks stay within the limit, keep their page and lose no words", () => {
  const words = Array.from({ length: 900 }, (_, i) => `word${i}`);
  const chunks = chunkPages([{ page: 2, text: words.join(" ") }, { page: 5, text: "Short." }]);
  assert.ok(chunks.length > 3);
  assert.ok(chunks.every(({ content }) => content.length <= CHUNK_CHARS));
  assert.deepEqual(chunks.map(({ ordinal }) => ordinal), chunks.map((_, i) => i));
  assert.deepEqual(chunks.at(-1), { ordinal: chunks.length - 1, page: 5, content: "Short." });
  const seen = new Set(chunks.flatMap(({ content }) => content.split(" ")));
  assert.ok(words.every((word) => seen.has(word)));
  assert.equal(seen.size, words.length + 1, "no word is cut in two");
});

test("text without any space is still split and ends", () => {
  const chunks = chunkPages([{ page: null, text: "x".repeat(5_000) }]);
  assert.ok(chunks.length >= 5 && chunks.every(({ content }) => content.length <= CHUNK_CHARS));
});

test("mock vectors: shared words are closer, and length is 1", async () => {
  const mock = createEmbedder({ dimensions: 64 });
  const [near, far] = await mock.embedDocuments(["refund policy is thirty days", "kubernetes cluster nodes"]);
  const [query] = await mock.embedQueries(["refund policy"]);
  const dot = (a: number[] = [], b: number[] = []): number => a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
  assert.ok(dot(query, near) > dot(query, far));
  assert.ok(Math.abs(dot(query, query) - 1) < 1e-9);
});

test("Voyage: sends the input type and restores the order of the results", async () => {
  let body: Record<string, unknown> = {};
  const fetchFn: typeof fetch = async (_url, init) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Response.json({ data: [{ index: 1, embedding: [0, 1] }, { index: 0, embedding: [1, 0] }] });
  };
  const voyage = createEmbedder({ dimensions: 2, voyageApiKey: "k", fetch: fetchFn });
  assert.deepEqual(await voyage.embedDocuments(["a", "b"]), [[1, 0], [0, 1]]);
  assert.equal(body.input_type, "document");
  assert.equal(body.output_dimension, 2);
  await voyage.embedQueries(["a", "b"]);
  assert.equal(body.input_type, "query");
});

test("Voyage: rate limit is marked as busy, bad replies are errors, the key never leaks", async () => {
  const failing = (reply: () => Response | Promise<Response>) =>
    createEmbedder({ dimensions: 2, voyageApiKey: "secret-key", fetch: async () => reply() }).embedDocuments(["a"]);
  const isError = (isBusy: boolean) => (err: unknown) =>
    err instanceof EmbeddingError && err.isBusy === isBusy && !err.message.includes("secret-key");
  await assert.rejects(failing(() => new Response("", { status: 429 })), isError(true));
  await assert.rejects(failing(() => new Response("", { status: 401 })), isError(false));
  await assert.rejects(failing(() => Response.json({ data: [{ index: 0, embedding: [1] }] })), isError(false));
  await assert.rejects(failing(() => Promise.reject(new Error("secret-key"))), isError(false));
});
