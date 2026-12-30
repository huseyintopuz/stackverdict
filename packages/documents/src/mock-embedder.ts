import type { Embedder } from "./types.js";

/** Counts words into buckets, so texts that share words are close. No network, no cost. */
export class MockEmbedder implements Embedder {
  readonly name = "mock";

  constructor(private readonly dimensions: number) {}

  async embedDocuments(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.embed(text));
  }

  async embedQueries(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.embed(text));
  }

  private embed(text: string): number[] {
    const vector = new Array<number>(this.dimensions).fill(0);
    for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [""]) {
      const bucket = hash(word) % this.dimensions;
      vector[bucket] = (vector[bucket] ?? 0) + 1;
    }
    const length = Math.hypot(...vector);
    return vector.map((value) => value / length);
  }
}

function hash(word: string): number {
  return [...word].reduce((sum, char) => (sum * 31 + (char.codePointAt(0) ?? 0)) >>> 0, 7);
}
