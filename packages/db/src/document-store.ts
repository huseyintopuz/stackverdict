import { and, asc, cosineDistance, desc, eq, gt, lte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema.js";

const { chunks, documents } = schema;

export interface NewDocument {
  ownerHash: string;
  title: string;
  mimeType: string;
  expiresAt: Date;
  chunks: { ordinal: number; page: number | null; content: string; embedding: number[] }[];
}

/** What a visitor may see of their own document. */
export interface DocumentSummary {
  id: string;
  title: string;
  mimeType: string | null;
  createdAt: Date;
  expiresAt: Date;
}

/** A chunk that matches a search. */
export interface DocumentHit {
  chunkId: string;
  title: string;
  page: number | null;
  content: string;
}

/** Every method except `deleteExpired` works on one owner's unexpired documents (ADR 0006). */
export interface DocumentStore {
  save(document: NewDocument): Promise<DocumentSummary>;
  list(ownerHash: string): Promise<DocumentSummary[]>;
  /** The closest chunks for each query vector, best first; a chunk can match several queries. */
  search(ownerHash: string, queries: number[][], limitPerQuery: number): Promise<DocumentHit[][]>;
  /** The first chunks in reading order, newest document first. */
  listChunks(ownerHash: string, limit: number): Promise<DocumentHit[]>;
  /** False when this owner has no such document. */
  remove(ownerHash: string, id: string): Promise<boolean>;
  deleteExpired(): Promise<void>;
}

const hit = { chunkId: chunks.id, title: documents.title, page: chunks.page, content: chunks.content };

const summary = {
  id: documents.id,
  title: documents.title,
  mimeType: documents.mimeType,
  createdAt: documents.createdAt,
  expiresAt: documents.expiresAt,
};

export function createDocumentStore(db: PgDatabase<PgQueryResultHKT, typeof schema>): DocumentStore {
  return {
    save: ({ chunks: newChunks, ...document }) =>
      db.transaction(async (tx) => {
        const [saved] = await tx.insert(documents).values(document).returning(summary);
        if (!saved) throw new Error("The document was not saved");
        await tx.insert(chunks).values(newChunks.map((chunk) => ({ ...chunk, documentId: saved.id })));
        return saved;
      }),

    list: async (ownerHash) =>
      db
        .select(summary)
        .from(documents)
        .where(and(eq(documents.ownerHash, ownerHash), gt(documents.expiresAt, new Date())))
        .orderBy(desc(documents.createdAt)),

    search: (ownerHash, queries, limitPerQuery) =>
      db.transaction(async (tx) => {
        // Without it the index looks at the nearest chunks of all visitors and may miss this one's.
        await tx.execute(sql`SELECT set_config('hnsw.iterative_scan', 'strict_order', true)`);
        const results: DocumentHit[][] = [];
        for (const query of queries) {
          results.push(
            await tx
              .select(hit)
              .from(chunks)
              .innerJoin(documents, eq(chunks.documentId, documents.id))
              .where(and(eq(documents.ownerHash, ownerHash), gt(documents.expiresAt, new Date())))
              .orderBy(asc(cosineDistance(chunks.embedding, query)))
              .limit(limitPerQuery),
          );
        }
        return results;
      }),

    listChunks: async (ownerHash, limit) =>
      db
        .select(hit)
        .from(chunks)
        .innerJoin(documents, eq(chunks.documentId, documents.id))
        .where(and(eq(documents.ownerHash, ownerHash), gt(documents.expiresAt, new Date())))
        .orderBy(desc(documents.createdAt), asc(documents.id), asc(chunks.ordinal))
        .limit(limit),

    remove: async (ownerHash, id) => {
      const removed = await db
        .delete(documents)
        .where(and(eq(documents.ownerHash, ownerHash), eq(documents.id, id)))
        .returning({ id: documents.id });
      return removed.length > 0;
    },

    deleteExpired: async () => {
      await db.delete(documents).where(lte(documents.expiresAt, new Date()));
    },
  };
}
