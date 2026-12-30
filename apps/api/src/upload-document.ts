import type { DocumentSummary } from "@stackverdict/db";
import { chunkPages, detectType, extractPages } from "@stackverdict/documents";
import { DOCUMENT_LIFETIME_MS, MAX_TITLE_CHARS } from "./constants.js";
import type { DocumentDeps } from "./types.js";

export interface Upload {
  ownerHash: string;
  fileName: string;
  bytes: Uint8Array;
}

/** File → text → chunks → vectors → database. The file itself is not kept (ADR 0006). */
export async function uploadDocument(
  { store, embedder }: Pick<DocumentDeps, "store" | "embedder">,
  { ownerHash, fileName, bytes }: Upload,
  signal: AbortSignal,
): Promise<DocumentSummary> {
  const mimeType = detectType(bytes);
  const chunks = chunkPages(await extractPages(bytes, mimeType));
  const vectors = await embedder.embedDocuments(chunks.map(({ content }) => content), signal);
  await store.deleteExpired();
  return store.save({
    ownerHash,
    title: toTitle(fileName),
    mimeType,
    expiresAt: new Date(Date.now() + DOCUMENT_LIFETIME_MS),
    chunks: chunks.map((chunk, i) => ({ ...chunk, embedding: vectors[i] ?? [] })),
  });
}

function toTitle(fileName: string): string {
  return fileName.replace(/\p{Cc}/gu, "").trim().slice(0, MAX_TITLE_CHARS) || "Untitled";
}
