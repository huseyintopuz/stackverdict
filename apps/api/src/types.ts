import type { Context, Hono } from "hono";
import type { LLMProvider, LLMTool } from "@stackverdict/llm";
import type { UsageLimiter } from "@stackverdict/limits";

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
}

export interface ComposedApp {
  app: Hono;
  port: number;
}
