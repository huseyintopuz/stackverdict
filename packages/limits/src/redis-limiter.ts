import { randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";
import { RELEASE_SCRIPT, RESERVE_SCRIPT } from "./redis-scripts.js";
import { secondsUntilUtcMidnight, utcDay } from "./time.js";
import type { LimitName, RedisConnection, ReserveResult, UsageLimiter, UsageLimits } from "./types.js";

/** The answers prefix is older than the others and must stay, or running counts would reset. */
const KEY_PREFIXES: Record<LimitName, string> = {
  answers: "stackverdict:usage",
  uploads: "stackverdict:uploads",
};
const DAY_KEY_TTL_SECONDS = 2 * 24 * 60 * 60;

/** Shared counter in Upstash Redis — correct across serverless instances and restarts. */
export class RedisUsageLimiter implements UsageLimiter {
  readonly store = "redis";
  private readonly redis: Redis;
  private readonly keyPrefix: string;

  constructor(
    name: LimitName,
    connection: RedisConnection,
    private readonly limits: UsageLimits,
    private readonly clock: () => number = Date.now,
  ) {
    this.redis = new Redis(connection);
    this.keyPrefix = KEY_PREFIXES[name];
  }

  async reserve(visitorId: string, count = 1): Promise<ReserveResult> {
    const { perVisitor, perDay, windowMs } = this.limits;
    const now = this.clock();
    const keys = [`${this.keyPrefix}:visitor:${visitorId}`, `${this.keyPrefix}:day:${utcDay(now)}`];
    const members = Array.from({ length: count }, () => `${now}-${randomUUID()}`);
    const args = [now, windowMs, perVisitor, perDay, DAY_KEY_TTL_SECONDS, ...members];
    const [reserved, value, remaining = 0, freeing = now] = toNumbers(await this.redis.eval<typeof args, unknown>(RESERVE_SCRIPT, keys, args));

    if (reserved === 1) {
      return { status: "reserved", remaining: value ?? 0, release: async () => this.release(keys, members) };
    }
    if (value === 1) {
      return { status: "limited", scope: "visitor", remaining, retryAfterSeconds: Math.ceil((freeing + windowMs - now) / 1000) };
    }
    return { status: "limited", scope: "daily", remaining, retryAfterSeconds: secondsUntilUtcMidnight(now) };
  }

  private async release(keys: string[], members: string[]): Promise<void> {
    await this.redis.eval<string[], unknown>(RELEASE_SCRIPT, keys, members);
  }
}

/** Redis returns the script's table as an array; anything else is treated as empty. */
function toNumbers(reply: unknown): (number | undefined)[] {
  return Array.isArray(reply) ? reply.map((v) => (typeof v === "number" ? v : Number(v))) : [];
}
