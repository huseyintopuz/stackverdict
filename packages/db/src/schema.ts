import {
  pgTable, uuid, text, timestamp, integer, jsonb, vector, index, uniqueIndex, pgEnum, real,
} from "drizzle-orm/pg-core";

export const messageRole = pgEnum("message_role", ["user", "assistant"]);

/** A research thread. Week 4 adds project memory on top of this. */
export const conversations = pgTable("conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: messageRole("role").notNull(),
  content: text("content").notNull(),
  model: text("model"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  latencyMs: integer("latency_ms"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("messages_conversation_idx").on(t.conversationId, t.createdAt)]);

/** Uploaded documents. Only their text is kept, for a limited time (ADR 0006). */
export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Hash of the secret kept in the visitor's browser. Every query must filter by it. */
  ownerHash: text("owner_hash").notNull(),
  title: text("title").notNull(),
  sourceUrl: text("source_url"),
  mimeType: text("mime_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** Never return a document after this time, even if it is not deleted yet. */
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  index("documents_owner_idx").on(t.ownerHash, t.expiresAt),
  index("documents_expires_idx").on(t.expiresAt),
]);

/** Output size of the embedding model. Changing it means embedding every chunk again. */
export const EMBEDDING_DIMENSIONS = 1024;

export const chunks = pgTable("chunks", {
  id: uuid("id").primaryKey().defaultRandom(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  ordinal: integer("ordinal").notNull(),
  /** 1-based page the chunk starts on; null for files without pages. */
  page: integer("page"),
  content: text("content").notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>(),
  embedding: vector("embedding", { dimensions: EMBEDDING_DIMENSIONS }).notNull(),
}, (t) => [
  uniqueIndex("chunks_document_ordinal_idx").on(t.documentId, t.ordinal),
  index("chunks_embedding_hnsw").using("hnsw", t.embedding.op("vector_cosine_ops")),
]);

/** Week 6 (evals): one row per question per run, so scores are queryable over time. */
export const evalResults = pgTable("eval_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  runId: text("run_id").notNull(),
  questionId: text("question_id").notNull(),
  variant: text("variant").notNull(), // e.g. "single-agent", "multi-agent"
  answer: text("answer").notNull(),
  coverageScore: real("coverage_score"),
  redFlagHit: integer("red_flag_hit"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  latencyMs: integer("latency_ms"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("eval_results_run_idx").on(t.runId)]);
