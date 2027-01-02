export type LimitScope = "visitor" | "daily";

/**
 * String discriminant on purpose: boolean discriminants only narrow under strictNullChecks,
 * and Vercel compiles the API entry without it.
 */
export type ReserveResult =
  | { status: "reserved"; remaining: number; release: () => Promise<void> }
  /** `remaining` can be above 0 when more than one use was asked for. */
  | { status: "limited"; scope: LimitScope; remaining: number; retryAfterSeconds: number };

/** Keeps the counters of different limits apart. */
export type LimitName = "answers" | "uploads";

/** Limits: per visitor per rolling window, plus a global cap per UTC day. */
export interface UsageLimits {
  perVisitor: number;
  perDay: number;
  windowMs: number;
}

/** Counts uses. `reserve` takes `count` of them (default 1), all or none, or says which limit is hit. */
export interface UsageLimiter {
  readonly store: string;
  reserve(visitorId: string, count?: number): Promise<ReserveResult>;
}

export interface RedisConnection {
  url: string;
  token: string;
}
