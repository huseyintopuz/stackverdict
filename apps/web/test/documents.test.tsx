import assert from "node:assert/strict";
import { beforeEach, test, type TestContext } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { openChatStream } from "../app/chat-api";
import { DOCUMENT_ERROR_TEXT, DOCUMENT_KEY_HEADER, FILE_TOO_LARGE_TEXT, MAX_UPLOAD_BYTES, UPLOAD_DAILY_LIMIT_TEXT } from "../app/constants";
import { deleteDocument, findFileProblem, listDocuments, uploadDocument } from "../app/document-api";
import { ensureDocumentKey, readDocumentKey } from "../app/document-key";
import { DocumentList } from "../app/document-list";

const KEY = "a".repeat(64);
const file = new File(["text"], "notes.txt");
const { signal } = new AbortController();

beforeEach(() => {
  const saved = new Map<string, string>();
  const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => void saved.set(key, value) };
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
});

function mockFetch(t: TestContext, reply: () => Response): { headers: () => Headers } {
  const mock = t.mock.method(globalThis, "fetch", async () => reply());
  return { headers: () => new Headers((mock.mock.calls.at(-1)?.arguments[1] as RequestInit | undefined)?.headers) };
}

test("the document key is made once, kept, and has the form the API accepts", () => {
  assert.equal(readDocumentKey(), null);
  const key = ensureDocumentKey();
  assert.match(key, /^[A-Za-z0-9_-]{32,128}$/);
  assert.equal(ensureDocumentKey(), key);
  assert.equal(readDocumentKey(), key);
});

test("uploading and listing send the key and read the document", async (t) => {
  const document = { id: "1", title: "notes.txt" };
  const { headers } = mockFetch(t, () => Response.json({ ...document, mimeType: null }, { status: 201 }));
  assert.deepEqual(await uploadDocument(file, KEY), document);
  assert.equal(headers().get(DOCUMENT_KEY_HEADER), KEY);
  t.mock.restoreAll();
  mockFetch(t, () => Response.json([document]));
  assert.deepEqual(await listDocuments(KEY, signal), [document]);
});

test("failed uploads explain themselves to the visitor", async (t) => {
  const failWith = async (reply: () => Response, message: string) => {
    mockFetch(t, reply);
    await assert.rejects(uploadDocument(file, KEY), { message });
    t.mock.restoreAll();
  };
  await failWith(() => Response.json({ error: "no_text", message: "No text found." }, { status: 422 }), "No text found.");
  await failWith(() => Response.json({ error: "upload_limit_reached", scope: "daily" }, { status: 429 }), UPLOAD_DAILY_LIMIT_TEXT);
  await failWith(() => new Response("<html>", { status: 502 }), DOCUMENT_ERROR_TEXT);
  await failWith(() => { throw new TypeError("Failed to fetch"); }, DOCUMENT_ERROR_TEXT);
});

test("deleting a document that is already gone is not an error", async (t) => {
  mockFetch(t, () => Response.json({ error: "not_found" }, { status: 404 }));
  await deleteDocument("1", KEY);
});

test("empty and oversized files are refused before they are sent", () => {
  assert.ok(findFileProblem({ size: 0 }));
  assert.equal(findFileProblem({ size: MAX_UPLOAD_BYTES }), null);
  assert.equal(findFileProblem({ size: MAX_UPLOAD_BYTES + 1 }), FILE_TOO_LARGE_TEXT);
});

test("a question carries the document key only when there are documents", async (t) => {
  const { headers } = mockFetch(t, () => new Response(""));
  await openChatStream([], signal, { kind: "chat", apiKey: "", documentKey: null, facts: [] });
  assert.equal(headers().has(DOCUMENT_KEY_HEADER), false);
  await openChatStream([], signal, { kind: "chat", apiKey: "", documentKey: KEY, facts: [] });
  assert.equal(headers().get(DOCUMENT_KEY_HEADER), KEY);
});

test("the list shows each document with its own delete button, and nothing when empty", () => {
  const render = (documents: { id: string; title: string }[]): string =>
    renderToStaticMarkup(<DocumentList documents={documents} uploading={null} error={null} onRemove={async () => {}} />);
  assert.equal(render([]), "");
  assert.match(render([{ id: "1", title: "policy.pdf" }]), /aria-label="Delete policy\.pdf"/);
});
