import { randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import { RELEASE_SCRIPT, RESERVE_SCRIPT } from "./redis-scripts.js";
import { secondsUntilUtcMidnight, utcDay } from "./time.js";
import type { RedisConnection, ReserveResult, UsageLimiter, UsageLimits } from "./types.js";

const KEY_PREFIX = "stackverdict:usage";
const DAY_KEY_TTL_SECONDS = 2 * 24 * 60 * 60;

/** Shared counter in Upstash Redis — correct across serverless instances and restarts. */
export class RedisUsageLimiter implements UsageLimiter {
  readonly store = "redis";
  private readonly redis: Redis;

  constructor(
    connection: RedisConnection,
    private readonly limits: UsageLimits,
    private readonly clock: () => number = Date.now,
  ) {
    this.redis = new Redis(connection);
  }

  async reserve(visitorId: string): Promise<ReserveResult> {
    const { perVisitor, perDay, windowMs } = this.limits;
    const now = this.clock();
    const keys = [`${KEY_PREFIX}:visitor:${visitorId}`, `${KEY_PREFIX}:day:${utcDay(now)}`];
    const member = `${now}-${randomUUID()}`;
    const args = [now, windowMs, perVisitor, perDay, member, DAY_KEY_TTL_SECONDS];
    const [reserved, value, oldest] = toNumbers(await this.redis.eval<typeof args, unknown>(RESERVE_SCRIPT, keys, args));

    if (reserved === 1) {
      return { status: "reserved", remaining: value ?? 0, release: async () => this.release(keys, member) };
    }
    if (value === 1) {
      return { status: "limited", scope: "visitor", retryAfterSeconds: Math.ceil(((oldest ?? now) + windowMs - now) / 1000) };
    }
    return { status: "limited", scope: "daily", retryAfterSeconds: secondsUntilUtcMidnight(now) };
  }

  private async release(keys: string[], member: string): Promise<void> {
    await this.redis.eval<string[], unknown>(RELEASE_SCRIPT, keys, [member]);
  }
}

/** Redis returns the script's table as an array; anything else is treated as empty. */
function toNumbers(reply: unknown): (number | undefined)[] {
  return Array.isArray(reply) ? reply.map((v) => (typeof v === "number" ? v : Number(v))) : [];
}
