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

  async reserve(visitorId: string): Promise<ReserveResult> {
    const { perVisitor, perDay, windowMs } = this.limits;
    const now = this.clock();
    this.rollDay(now);
    const recent = (this.visits.get(visitorId) ?? []).filter((t) => now - t < windowMs);

    if (recent.length >= perVisitor) {
      return { status: "limited", scope: "visitor", retryAfterSeconds: Math.ceil(((recent[0] ?? now) + windowMs - now) / 1000) };
    }
    if (this.dayCount >= perDay) return { status: "limited", scope: "daily", retryAfterSeconds: secondsUntilUtcMidnight(now) };

    recent.push(now);
    this.visits.set(visitorId, recent);
    this.dayCount += 1;
    return { status: "reserved", remaining: perVisitor - recent.length, release: async () => this.release(visitorId, now) };
  }

  private release(visitorId: string, at: number): void {
    this.visits.set(visitorId, (this.visits.get(visitorId) ?? []).filter((t) => t !== at));
    if (this.day === utcDay(at)) this.dayCount = Math.max(0, this.dayCount - 1);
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
