import { and, desc, eq, gt, lte } from "drizzle-orm";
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

/** Every method except `deleteExpired` works on one owner's unexpired documents (ADR 0006). */
export interface DocumentStore {
  save(document: NewDocument): Promise<DocumentSummary>;
  list(ownerHash: string): Promise<DocumentSummary[]>;
  /** False when this owner has no such document. */
  remove(ownerHash: string, id: string): Promise<boolean>;
  deleteExpired(): Promise<void>;
}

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
