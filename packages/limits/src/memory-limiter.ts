import { secondsUntilUtcMidnight, utcDay } from "./time.js";
import type { ReserveResult, UsageLimiter, UsageLimits } from "./types.js";

/**
 * In-process counter. Only correct for one long-running server (local dev); serverless
 * instances each get their own copy, so production uses RedisUsageLimiter.
 */
export class MemoryUsageLimiter implements UsageLimiter {
  readonly store = "memory";
  private readonly visits = new Map<string, number[]>();
  private day = "";
  private dayCount = 0;

  constructor(
    private readonly limits: UsageLimits,
    private readonly clock: () => number = Date.now,
  ) {}

  async reserve(visitorId: string, count = 1): Promise<ReserveResult> {
    const { perVisitor, perDay, windowMs } = this.limits;
    const now = this.clock();
    this.rollDay(now);
    const recent = (this.visits.get(visitorId) ?? []).filter((t) => now - t < windowMs);

    const remaining = Math.max(0, perVisitor - recent.length);
    if (count > remaining) {
      // The use that has to expire before there is room for all of `count`.
      const freeing = recent[count - remaining - 1] ?? now;
      return { status: "limited", scope: "visitor", remaining, retryAfterSeconds: Math.ceil((freeing + windowMs - now) / 1000) };
    }
    if (this.dayCount + count > perDay) {
      return { status: "limited", scope: "daily", remaining, retryAfterSeconds: secondsUntilUtcMidnight(now) };
    }

    this.visits.set(visitorId, [...recent, ...Array<number>(count).fill(now)]);
    this.dayCount += count;
    return { status: "reserved", remaining: remaining - count, release: async () => this.release(visitorId, now, count) };
  }

  private release(visitorId: string, at: number, count: number): void {
    const visits = this.visits.get(visitorId) ?? [];
    const first = visits.indexOf(at);
    // Another request in the same millisecond keeps its own uses.
    this.visits.set(visitorId, visits.filter((_, i) => first === -1 || i < first || i >= first + count));
    if (this.day === utcDay(at)) this.dayCount = Math.max(0, this.dayCount - count);
  }

  private rollDay(now: number): void {
    const today = utcDay(now);
    if (today === this.day) return;
    this.day = today;
    this.dayCount = 0;
    for (const [id, times] of this.visits) {
      if (!times.some((t) => now - t < this.limits.windowMs)) this.visits.delete(id);
    }
  }
}
