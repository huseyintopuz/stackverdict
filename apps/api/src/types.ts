import type { Context, Hono } from "hono";
import type { StepEvent } from "@stackverdict/agents";
import type { DocumentStore } from "@stackverdict/db";
import type { Embedder } from "@stackverdict/documents";
import type { LLMProvider, LLMTool, StreamEvent } from "@stackverdict/llm";
import type { UsageLimiter } from "@stackverdict/limits";

/**
 * Sent on the chat stream next to the provider's events: the browser should store this fact.
 * `replacesId` is the stored fact it makes outdated.
 */
export interface FactEvent {
  type: "fact";
  id: string;
  text: string;
  replacesId: string | null;
}

/** Everything the streams of /chat and /adr can carry. Only /adr sends steps. */
export type ChatEvent = StreamEvent | FactEvent | StepEvent;

/** What document uploads need; built in compose.ts. */
export interface DocumentDeps {
  store: DocumentStore;
  embedder: Embedder;
  /** Uploads have their own limit, apart from free answers. */
  limiter: UsageLimiter;
}

/** Everything createApp needs; built in compose.ts. */
export interface AppDeps {
  /** Provider on the server's own key — the free, rate-limited path. */
  llm: LLMProvider;
  /** Builds a provider on a visitor's own key. The key is never logged or stored. */
  createUserProvider: (apiKey: string) => LLMProvider;
  /** Read-only tools offered to the model on every answer. */
  tools: LLMTool[];
  limiter: UsageLimiter;
  /** Stable id for the caller (client IP), used for the free-answer limit. */
  getVisitorId: (c: Context) => string;
  webOrigin: string;
  /** Undefined turns document uploads off (no database or embedding key). */
  documents: DocumentDeps | undefined;
}

export interface ComposedApp {
  app: Hono;
  port: number;
}
