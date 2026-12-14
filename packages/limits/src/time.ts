export const DAY_MS = 24 * 60 * 60 * 1000;

export function utcDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function secondsUntilUtcMidnight(time: number): number {
  return Math.ceil((DAY_MS - (time % DAY_MS)) / 1000);
}
