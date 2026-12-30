import { MockEmbedder } from "./mock-embedder.js";
import type { Embedder, EmbedderConfig } from "./types.js";
import { VoyageEmbedder } from "./voyage-embedder.js";

export { chunkPages } from "./chunk-pages.js";
export { DocumentError, EmbeddingError, type DocumentErrorCode } from "./errors.js";
export { detectType, extractPages } from "./extract-pages.js";
export type { DocumentChunk, DocumentMimeType, DocumentPage, Embedder } from "./types.js";

export function createEmbedder({ dimensions, voyageApiKey, fetch: fetchFn = fetch }: EmbedderConfig): Embedder {
  return voyageApiKey ? new VoyageEmbedder({ apiKey: voyageApiKey, dimensions, fetch: fetchFn }) : new MockEmbedder(dimensions);
}
