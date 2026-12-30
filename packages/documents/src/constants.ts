/**
 * Voyage's free tier takes 10,000 tokens per minute without a card. This many characters,
 * plus the overlap between chunks, stay below that in one request (ADR 0006). Measured on
 * Turkish, which needs more tokens than English: 2.8 characters per token.
 */
export const MAX_DOCUMENT_CHARS = 20_000;
export const MAX_DOCUMENT_PAGES = 15;

/** About 300 tokens: small enough to cite precisely, large enough to keep its context. */
export const CHUNK_CHARS = 1_200;
/** Repeated at the start of the next chunk, so a sentence cut in two is still found. */
export const CHUNK_OVERLAP_CHARS = 150;

export const VOYAGE_EMBEDDINGS_URL = "https://ai.mongodb.com/v1/embeddings";
export const VOYAGE_MODEL = "voyage-4-lite";
export const EMBEDDING_TIMEOUT_MS = 20_000;
