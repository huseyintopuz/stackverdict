export * from "./types.js";
export { MemoryUsageLimiter } from "./memory-limiter.js";
export { RedisUsageLimiter } from "./redis-limiter.js";

import { MemoryUsageLimiter } from "./memory-limiter.js";
import { RedisUsageLimiter } from "./redis-limiter.js";
import type { LimitName, RedisConnection, UsageLimiter, UsageLimits } from "./types.js";

/** Redis when a connection is given, otherwise the in-memory limiter (local dev only). */
export function createUsageLimiter(name: LimitName, limits: UsageLimits, redis?: RedisConnection): UsageLimiter {
  return redis ? new RedisUsageLimiter(name, redis, limits) : new MemoryUsageLimiter(limits);
}
