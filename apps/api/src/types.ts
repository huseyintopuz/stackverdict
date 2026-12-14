import type { Context } from "hono";
import type { LLMProvider } from "@stackverdict/llm";
import type { UsageLimiter } from "./usage-limiter.js";

/** Everything createApp needs; built in index.ts. */
export interface AppDeps {
  /** Provider on the server's own key — the free, rate-limited path. */
  llm: LLMProvider;
  /** Builds a provider on a visitor's own key. The key is never logged or stored. */
  createUserProvider: (apiKey: string) => LLMProvider;
  limiter: UsageLimiter;
  /** Stable id for the caller (client IP), used for the free-answer limit. */
  getVisitorId: (c: Context) => string;
  webOrigin: string;
}

export type LimitScope = "visitor" | "daily";

export type ReserveResult =
  | { ok: true; remaining: number; release: () => void }
  | { ok: false; scope: LimitScope; retryAfterSeconds: number };

export interface UsageLimiterOptions {
  perVisitor: number;
  perDay: number;
  windowMs: number;
  now?: () => number;
}
