export type LimitScope = "visitor" | "daily";

/**
 * String discriminant on purpose: boolean discriminants only narrow under strictNullChecks,
 * and Vercel compiles the API entry without it.
 */
export type ReserveResult =
  | { status: "reserved"; remaining: number; release: () => Promise<void> }
  | { status: "limited"; scope: LimitScope; retryAfterSeconds: number };

/** Free-answer limits: per visitor per rolling window, plus a global cap per UTC day. */
export interface UsageLimits {
  perVisitor: number;
  perDay: number;
  windowMs: number;
}

/** Counts free answers. `reserve` takes one or says which limit is hit. */
export interface UsageLimiter {
  readonly store: string;
  reserve(visitorId: string): Promise<ReserveResult>;
}

export interface RedisConnection {
  url: string;
  token: string;
}
