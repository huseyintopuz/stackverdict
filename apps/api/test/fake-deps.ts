import { randomUUID } from "node:crypto";
import type { DocumentStore, NewDocument } from "@stackverdict/db";
import { createEmbedder, type Embedder } from "@stackverdict/documents";
import { MemoryUsageLimiter } from "@stackverdict/limits";
import type { LLMProvider } from "@stackverdict/llm";
import type { AppDeps, DocumentDeps } from "../src/types.js";

export interface FakeStore extends DocumentStore {
  saved: (NewDocument & { id: string })[];
}

export function createFakeStore(): FakeStore {
  const saved: FakeStore["saved"] = [];
  const toSummary = ({ id, title, mimeType, expiresAt }: NewDocument & { id: string }) => ({ id, title, mimeType, expiresAt, createdAt: new Date() });
  return {
    saved,
    save: async (document) => {
      const row = { ...document, id: randomUUID() };
      saved.push(row);
      return toSummary(row);
    },
    list: async (ownerHash) => saved.filter((d) => d.ownerHash === ownerHash).map(toSummary),
    remove: async (ownerHash, id) => {
      const at = saved.findIndex((d) => d.ownerHash === ownerHash && d.id === id);
      if (at !== -1) saved.splice(at, 1);
      return at !== -1;
    },
    deleteExpired: async () => {},
  };
}

export function createDocumentDeps(store: DocumentStore, embedder: Embedder = createEmbedder({ dimensions: 8 })): DocumentDeps {
  return { store, embedder, limiter: new MemoryUsageLimiter({ perVisitor: 2, perDay: 100, windowMs: 60_000 }) };
}

export function createDeps(documents: DocumentDeps | undefined): AppDeps {
  const llm: LLMProvider = {
    name: "fake",
    async *streamChat() {
      yield { type: "error", message: "not used" };
    },
  };
  return {
    llm,
    createUserProvider: () => llm,
    tools: [],
    limiter: new MemoryUsageLimiter({ perVisitor: 1, perDay: 1, windowMs: 1_000 }),
    getVisitorId: () => "visitor",
    webOrigin: "https://web.example",
    documents,
  };
}
