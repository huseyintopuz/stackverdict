export * from "./types.js";
export { MemoryUsageLimiter } from "./memory-limiter.js";
export { RedisUsageLimiter } from "./redis-limiter.js";

import { MemoryUsageLimiter } from "./memory-limiter.js";
import { RedisUsageLimiter } from "./redis-limiter.js";
import type { RedisConnection, UsageLimiter, UsageLimits } from "./types.js";

/** Redis when a connection is given, otherwise the in-memory limiter (local dev only). */
export function createUsageLimiter(limits: UsageLimits, redis?: RedisConnection): UsageLimiter {
  return redis ? new RedisUsageLimiter(redis, limits) : new MemoryUsageLimiter(limits);
}
