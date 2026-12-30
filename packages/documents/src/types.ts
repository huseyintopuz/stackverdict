export type DocumentMimeType = "application/pdf" | "text/plain";

export interface DocumentPage {
  /** 1-based; null for files without pages. */
  page: number | null;
  text: string;
}

export interface DocumentChunk {
  ordinal: number;
  page: number | null;
  content: string;
}

/** Turns text into vectors. Documents and queries are embedded differently. */
export interface Embedder {
  readonly name: string;
  embedDocuments(texts: string[], signal?: AbortSignal): Promise<number[][]>;
  embedQueries(texts: string[], signal?: AbortSignal): Promise<number[][]>;
}

export interface EmbedderConfig {
  dimensions: number;
  /** Without it the mock embedder is used (local development and tests only). */
  voyageApiKey?: string;
  /** Replaced in tests. */
  fetch?: typeof fetch;
}
