import { setTimeout as sleep } from "node:timers/promises";

export interface Pacer {
  record: () => void;
  /** Resolves once at most `maxRecent` requests happened within the window. */
  wait: () => Promise<void>;
}

/** Spaces out questions so that a rate limit is not part of what the eval measures. */
export function createPacer(maxRecent: number, windowMs: number): Pacer {
  const times: number[] = [];
  return {
    record: () => void times.push(Date.now()),
    wait: async () => {
      const blocking = times.at(-1 - maxRecent);
      if (blocking !== undefined) await sleep(Math.max(0, blocking + windowMs - Date.now()));
    },
  };
}
