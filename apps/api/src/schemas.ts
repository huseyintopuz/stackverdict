import { z } from "zod";
import { MAX_FACT_CHARS, MAX_FACTS } from "./constants.js";

export const MAX_MESSAGE_CHARS = 20_000;
export const MAX_MESSAGES = 50;

/** Something the visitor said about their project. The browser stores it and sends it along. */
export const ProjectFact = z.object({ id: z.uuid(), text: z.string().trim().min(1).max(MAX_FACT_CHARS) });
export type ProjectFact = z.infer<typeof ProjectFact>;

export const ChatBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(MAX_MESSAGE_CHARS) }))
    .min(1)
    .max(MAX_MESSAGES),
  /** Missing means the client cannot remember facts, so the model is not offered the tool. */
  facts: z.array(ProjectFact).max(MAX_FACTS).optional(),
});

export type ChatBody = z.infer<typeof ChatBody>;

/** A visitor's own provider key: shape check only, the provider validates it. */
export const UserApiKey = z.string().trim().min(20).max(300);

/** Random secret made by the browser: long enough that it cannot be guessed. */
export const DocumentKey = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);

export const DocumentId = z.uuid();

/** Env read by the composition root (index.ts). Defaults live here only. */
export const ApiEnv = z.object({
  API_PORT: z.coerce.number().int().positive().default(8787),
  WEB_ORIGIN: z.url().default("http://localhost:3000"),
  /** Behind a host proxy (Fly, Render, Railway…): take the client IP from X-Forwarded-For. */
  TRUST_PROXY: z.stringbool().default(false),
  /** Read-only GitHub token for the github_repo tool; without it GitHub allows 60 requests/hour. */
  GITHUB_TOKEN: z.string().trim().optional(),
  /** Postgres for uploaded documents; uploads are off without it. */
  DATABASE_URL: z.string().optional(),
  /** Voyage key for embeddings. Without it: mock vectors locally, uploads off on Vercel. */
  VOYAGE_API_KEY: z.string().trim().optional(),
  /** Set by Vercel on its builds and functions. */
  VERCEL: z.string().optional(),
  /** Upstash Redis for the shared free-answer counter (Vercel Marketplace may name them KV_REST_API_*). */
  UPSTASH_REDIS_REST_URL: z.url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  KV_REST_API_URL: z.url().optional(),
  KV_REST_API_TOKEN: z.string().min(1).optional(),
});
export type ApiEnv = z.infer<typeof ApiEnv>;
