import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createDb, createDocumentStore, EMBEDDING_DIMENSIONS } from "@stackverdict/db";
import { chunkPages, createEmbedder, type Embedder } from "@stackverdict/documents";
import type { LLMTool } from "@stackverdict/llm";
import { createDocumentTool } from "../apps/api/src/document-tool.js";
import { createPacer } from "./pacer.js";

/** Voyage allows 3 requests per minute without a card. One is kept free for a second search. */
const MAX_RECENT_REQUESTS = 1;
const DOCUMENT_LIFETIME_MS = 60 * 60 * 1000;
const PAGE_BREAK = "<!-- page -->";

export interface DocumentSearch {
  tool: LLMTool;
  /** Waits until the next question's searches fit into the embedding rate limit. */
  waitForCapacity: () => Promise<void>;
  close: () => Promise<void>;
}

export function splitPages(text: string): { page: number; text: string }[] {
  return text.split(PAGE_BREAK).map((page, i) => ({ page: i + 1, text: page.trim() }));
}

/** Saves the document like an upload of the live API and searches it with the same tool. */
export async function openDocumentSearch(fileName: string, env: NodeJS.ProcessEnv): Promise<DocumentSearch> {
  const text = await readFile(new URL(`./documents/${fileName}`, import.meta.url), "utf8");
  const chunks = chunkPages(splitPages(text));
  const pacer = createPacer(MAX_RECENT_REQUESTS, env.VOYAGE_API_KEY ? 61_000 : 0);
  const embedder = countRequests(createEmbedder({ dimensions: EMBEDDING_DIMENSIONS, voyageApiKey: env.VOYAGE_API_KEY }), pacer.record);
  const vectors = await embedder.embedDocuments(chunks.map(({ content }) => content));

  const db = createDb(env.DATABASE_URL);
  const store = createDocumentStore(db);
  const ownerHash = `eval-${randomUUID()}`;
  const { id } = await store.save({
    ownerHash,
    title: fileName,
    mimeType: "text/plain",
    expiresAt: new Date(Date.now() + DOCUMENT_LIFETIME_MS),
    chunks: chunks.map((chunk, i) => ({ ...chunk, embedding: vectors[i] ?? [] })),
  });
  return {
    tool: createDocumentTool({ store, embedder }, ownerHash, [fileName]),
    waitForCapacity: pacer.wait,
    close: async () => {
      await store.remove(ownerHash, id);
      await db.$client.end();
    },
  };
}

function countRequests(embedder: Embedder, record: () => void): Embedder {
  return {
    name: embedder.name,
    embedDocuments: (texts, signal) => {
      record();
      return embedder.embedDocuments(texts, signal);
    },
    embedQueries: (texts, signal) => {
      record();
      return embedder.embedQueries(texts, signal);
    },
  };
}
