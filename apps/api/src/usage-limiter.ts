import type { ReserveResult, UsageLimiterOptions } from "./types.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * In-memory free-answer counter: a rolling per-visitor limit plus a per-UTC-day global cap.
 * Resets on restart — fine for one small demo server; move to Redis/Postgres if abuse shows up.
 */
export class UsageLimiter {
  private readonly visits = new Map<string, number[]>();
  private day = "";
  private dayCount = 0;

  constructor(private readonly opts: UsageLimiterOptions) {}

  /** Takes one free answer for the visitor, or says which limit is hit. */
  reserve(visitorId: string): ReserveResult {
    const { perVisitor, perDay, windowMs, now: clock = Date.now } = this.opts;
    const now = clock();
    this.rollDay(now);
    const recent = this.recentVisits(visitorId, now);

    if (recent.length >= perVisitor) {
      return { ok: false, scope: "visitor", retryAfterSeconds: Math.ceil(((recent[0] ?? now) + windowMs - now) / 1000) };
    }
    if (this.dayCount >= perDay) {
      return { ok: false, scope: "daily", retryAfterSeconds: Math.ceil((DAY_MS - (now % DAY_MS)) / 1000) };
    }

    recent.push(now);
    this.visits.set(visitorId, recent);
    this.dayCount += 1;
    return { ok: true, remaining: perVisitor - recent.length, release: () => this.release(visitorId, now) };
  }

  /** Gives a reservation back — for answers that failed before any text was sent. */
  private release(visitorId: string, at: number): void {
    const recent = this.visits.get(visitorId) ?? [];
    this.visits.set(visitorId, recent.filter((t) => t !== at));
    if (this.day === utcDay(at)) this.dayCount = Math.max(0, this.dayCount - 1);
  }

  private recentVisits(visitorId: string, now: number): number[] {
    return (this.visits.get(visitorId) ?? []).filter((t) => now - t < this.opts.windowMs);
  }

  private rollDay(now: number): void {
    const today = utcDay(now);
    if (today === this.day) return;
    this.day = today;
    this.dayCount = 0;
    for (const [id, times] of this.visits) {
      if (!times.some((t) => now - t < this.opts.windowMs)) this.visits.delete(id);
    }
  }
}

function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}
