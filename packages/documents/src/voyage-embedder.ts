import { z } from "zod";
import { EMBEDDING_TIMEOUT_MS, VOYAGE_EMBEDDINGS_URL, VOYAGE_MODEL } from "./constants.js";
import { EmbeddingError } from "./errors.js";
import type { Embedder } from "./types.js";

type InputType = "document" | "query";

export interface VoyageOptions {
  apiKey: string;
  dimensions: number;
  fetch: typeof fetch;
}

/** Voyage AI over HTTP. Errors never include the key or the text that was sent. */
export class VoyageEmbedder implements Embedder {
  readonly name = "voyage";

  constructor(private readonly options: VoyageOptions) {}

  async embedDocuments(texts: string[], signal?: AbortSignal): Promise<number[][]> {
    return texts.length ? this.embed(texts, "document", signal) : [];
  }

  /** All queries in one request: the free tier allows only 3 requests per minute. */
  async embedQueries(texts: string[], signal?: AbortSignal): Promise<number[][]> {
    return texts.length ? this.embed(texts, "query", signal) : [];
  }

  private async embed(input: string[], inputType: InputType, signal?: AbortSignal): Promise<number[][]> {
    const res = await this.request(input, inputType, signal);
    if (!res.ok) throw new EmbeddingError(`Voyage answered with HTTP ${res.status}`, res.status === 429);

    const vector = z.array(z.number()).length(this.options.dimensions);
    const Body = z.object({ data: z.array(z.object({ index: z.number(), embedding: vector })).length(input.length) });
    const parsed = Body.safeParse(await res.json().catch((): unknown => null));
    if (!parsed.success) throw new EmbeddingError("Voyage sent an unexpected response");
    return parsed.data.data.sort((a, b) => a.index - b.index).map(({ embedding }) => embedding);
  }

  private async request(input: string[], inputType: InputType, signal?: AbortSignal): Promise<Response> {
    const { apiKey, dimensions, fetch: fetchFn } = this.options;
    const timeout = AbortSignal.timeout(EMBEDDING_TIMEOUT_MS);
    try {
      return await fetchFn(VOYAGE_EMBEDDINGS_URL, {
        method: "POST",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        // Without truncation a text that is too long is an error instead of being cut silently.
        body: JSON.stringify({ input, model: VOYAGE_MODEL, input_type: inputType, output_dimension: dimensions, truncation: false }),
      });
    } catch {
      throw new EmbeddingError("Voyage could not be reached");
    }
  }
}
