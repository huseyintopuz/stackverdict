import { z } from "zod";
import type { DocumentHit, DocumentStore } from "@stackverdict/db";
import { EmbeddingError } from "@stackverdict/documents";
import type { LLMTool, Passage } from "@stackverdict/llm";
import { DOCUMENT_TOOL_NAME, MAX_DOCUMENT_QUERIES, MAX_FALLBACK_PASSAGES, MAX_PASSAGES, PASSAGES_PER_QUERY } from "./constants.js";
import { toOwnerHash } from "./owner-hash.js";
import type { DocumentDeps } from "./types.js";

const Input = z.object({
  queries: z
    .array(z.string().trim().min(1).max(300))
    .min(1)
    .max(MAX_DOCUMENT_QUERIES)
    .describe("What to look for, each as a short question or phrase. Put everything you need into one call."),
});

/** Only for visitors with documents: an extra tool costs tokens on every answer. */
export async function findDocumentTool(key: string | undefined, documents: DocumentDeps | undefined): Promise<LLMTool | null> {
  const ownerHash = toOwnerHash(key);
  if (!documents || !ownerHash) return null;
  const titles = (await documents.store.list(ownerHash)).map(({ title }) => title);
  return titles.length ? createDocumentTool(documents, ownerHash, titles) : null;
}

/** Lets the model search one visitor's documents. The owner is fixed here, never chosen by the model. */
export function createDocumentTool(
  { store, embedder }: Pick<DocumentDeps, "store" | "embedder">,
  ownerHash: string,
  titles: string[],
): LLMTool {
  return {
    name: DOCUMENT_TOOL_NAME,
    description: `Finds the passages of the user's uploaded documents that best match each query. Uploaded: ${JSON.stringify(titles)}`,
    inputSchema: { ...z.toJSONSchema(Input), type: "object" },
    run: async (raw, signal) => {
      const parsed = Input.safeParse(raw);
      if (!parsed.success) throw new Error(`Invalid input: ${z.prettifyError(parsed.error)}`);
      try {
        const vectors = await embedder.embedQueries(parsed.data.queries, signal).catch(nullWhenBusy);
        const hits = vectors
          ? mergeHits(await store.search(ownerHash, vectors, PASSAGES_PER_QUERY))
          : await readEverything(store, ownerHash);
        return hits.map(toPassage);
      } catch (err) {
        throw toSafeError(err);
      }
    },
  };
}

function nullWhenBusy(err: unknown): null {
  if (err instanceof EmbeddingError && err.isBusy) return null;
  throw err;
}

/** Without vectors nothing can be ranked, so it is all or nothing: a part could hide the answer. */
async function readEverything(store: DocumentStore, ownerHash: string): Promise<DocumentHit[]> {
  const hits = await store.listChunks(ownerHash, MAX_FALLBACK_PASSAGES + 1);
  if (hits.length > MAX_FALLBACK_PASSAGES) throw new EmbeddingError("Too much text to send without a search", true);
  return hits;
}

/** Takes the best hit of every query first, then the second best, and so on, without repeats. */
function mergeHits(results: DocumentHit[][]): DocumentHit[] {
  const byRank = Array.from({ length: PASSAGES_PER_QUERY }, (_, rank) => results.flatMap((hits) => hits[rank] ?? []));
  return [...new Map(byRank.flat().map((hit) => [hit.chunkId, hit])).values()].slice(0, MAX_PASSAGES);
}

/**
 * Split into sentences and lines, so a citation quotes a sentence instead of the whole chunk. A line
 * that goes on in lower case is a sentence the PDF wrapped. Spaces stay, because quotes join pieces.
 */
function toPassage({ chunkId, title, page, content }: DocumentHit): Passage {
  const pieces = content.split(/(?<=[.!?]\s+)(?=\S)|(?<=\n)(?=[^\s\p{Ll}])/u);
  return { id: chunkId, title, page, pieces };
}

/** The model reads this message; the original can hold query parameters. */
function toSafeError(err: unknown): Error {
  const isBusy = err instanceof EmbeddingError && err.isBusy;
  if (!isBusy) console.error("Document search failed:", err instanceof Error ? err.name : "unknown error");
  return new Error(isBusy ? "Document search is busy. Do not call it again now; tell the user to try again in a minute." : "Document search failed.");
}
