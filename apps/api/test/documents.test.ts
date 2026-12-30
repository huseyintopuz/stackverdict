import assert from "node:assert/strict";
import { test } from "node:test";
import { EmbeddingError, type Embedder } from "@stackverdict/documents";
import { DOCUMENT_KEY_HEADER, MAX_UPLOAD_BYTES } from "../src/constants.js";
import { createApp } from "../src/create-app.js";
import { createDeps, createDocumentDeps, createFakeStore } from "./fake-deps.js";

const KEY = "a".repeat(43);
const OTHER_KEY = "b".repeat(43);
type App = ReturnType<typeof createApp>;

function setup(embedder?: Embedder) {
  const store = createFakeStore();
  return { store, app: createApp(createDeps(createDocumentDeps(store, embedder))) };
}

function call(app: App, path: string, init: RequestInit = {}, key = KEY): Response | Promise<Response> {
  return app.request(path, { ...init, headers: { [DOCUMENT_KEY_HEADER]: key } });
}

function upload(app: App, content: BlobPart, name = "notes.txt"): Response | Promise<Response> {
  const body = new FormData();
  body.set("file", new File([content], name));
  return call(app, "/documents", { method: "POST", body });
}

const errorOf = async (res: Response): Promise<unknown> => ((await res.json()) as { error?: unknown }).error;

test("upload, list and delete, visible to the owner only", async () => {
  const { app, store } = setup();
  const res = await upload(app, "Refunds take 30 days.", "policy.txt");
  assert.equal(res.status, 201);
  const { id, title } = (await res.json()) as { id: string; title: string };
  assert.equal(title, "policy.txt");
  assert.equal(store.saved[0]?.chunks[0]?.embedding.length, 8);
  assert.ok(!JSON.stringify(store.saved).includes(KEY), "only the hash of the key is stored");

  assert.equal(((await (await call(app, "/documents")).json()) as unknown[]).length, 1);
  assert.deepEqual(await (await call(app, "/documents", {}, OTHER_KEY)).json(), []);
  assert.equal((await call(app, `/documents/${id}`, { method: "DELETE" }, OTHER_KEY)).status, 404);
  assert.equal((await call(app, `/documents/${id}`, { method: "DELETE" })).status, 204);
  assert.equal(store.saved.length, 0);
});

test("a missing or short key, a bad id and a missing file are refused", async () => {
  const { app } = setup();
  assert.equal((await app.request("/documents")).status, 400);
  assert.equal(await errorOf(await call(app, "/documents", {}, "short")), "invalid_document_key");
  assert.equal((await call(app, "/documents/not-an-id", { method: "DELETE" })).status, 404);
  assert.equal((await call(app, "/documents", { method: "POST", body: new FormData() })).status, 400);
});

test("too large files are refused and use up no upload", async () => {
  const { app } = setup();
  for (const size of [MAX_UPLOAD_BYTES + 1, MAX_UPLOAD_BYTES * 2]) {
    const res = await upload(app, new Uint8Array(size));
    assert.equal(res.status, 413);
    assert.equal(await errorOf(res), "file_too_large");
  }
  assert.equal((await upload(app, "ok")).status, 201);
});

test("an unusable file is explained, and uploads are limited per visitor", async () => {
  const { app } = setup();
  const res = await upload(app, new Uint8Array([0x89, 0x50, 0xff]), "photo.png");
  assert.equal(res.status, 422);
  assert.equal(await errorOf(res), "unsupported_type");
  assert.equal((await upload(app, "ok")).status, 201);
  const limited = await upload(app, "one too many");
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("Retry-After")) > 0);
});

test("a busy embedding service gives the upload back and saves nothing", async () => {
  const busy = async (): Promise<never> => {
    throw new EmbeddingError("busy", true);
  };
  const { app, store } = setup({ name: "busy", embedDocuments: busy, embedQueries: busy });
  for (let i = 0; i < 3; i++) assert.equal((await upload(app, "text")).status, 503);
  assert.equal(store.saved.length, 0);
});

test("a database error shows and logs no document text", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const store = createFakeStore();
  store.save = async () => {
    throw new Error("Failed query, params: TOP SECRET TEXT", { cause: { code: "53100" } });
  };
  const res = await upload(createApp(createDeps(createDocumentDeps(store))), "TOP SECRET TEXT");
  assert.equal(res.status, 500);
  assert.ok(!(await res.text()).includes("SECRET"));
  assert.match(JSON.stringify(log.mock.calls[0]?.arguments), /53100/);
  assert.doesNotMatch(JSON.stringify(log.mock.calls[0]?.arguments), /SECRET/);
});

test("without a database uploads are off and the rest works", async () => {
  const app = createApp(createDeps(undefined));
  assert.equal((await call(app, "/documents")).status, 503);
  assert.equal((await app.request("/health")).status, 200);
});

test("CORS allows only the web origin", async () => {
  const { app } = setup();
  const preflight = (path: string, Origin: string): Response | Promise<Response> =>
    app.request(path, { method: "OPTIONS", headers: { Origin, "Access-Control-Request-Method": "DELETE" } });
  for (const path of ["/documents", "/documents/x"]) {
    const { headers } = await preflight(path, "https://web.example");
    assert.equal(headers.get("Access-Control-Allow-Origin"), "https://web.example");
    assert.match(headers.get("Access-Control-Allow-Methods") ?? "", /DELETE/);
    assert.match(headers.get("Access-Control-Allow-Headers") ?? "", new RegExp(DOCUMENT_KEY_HEADER, "i"));
    assert.notEqual((await preflight(path, "https://evil.example")).headers.get("Access-Control-Allow-Origin"), "https://evil.example");
  }
});
