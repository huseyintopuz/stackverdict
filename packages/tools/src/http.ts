import { USER_AGENT } from "./constants.js";
import type { GetJson } from "./types.js";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    host: string,
  ) {
    super(`${host} answered with HTTP ${status}`);
    this.name = "HttpError";
  }
}

export function createGetJson(fetchFn: typeof fetch, headers: Record<string, string> = {}): GetJson {
  return async (url, signal) => {
    const res = await fetchFn(url, { signal, headers: { "User-Agent": USER_AGENT, ...headers } });
    if (!res.ok) throw new HttpError(res.status, new URL(url).host);
    return res.json();
  };
}

/** For extra facts: a failed lookup becomes null instead of failing the whole tool. */
export async function optional<T>(lookup: Promise<T>): Promise<T | null> {
  return lookup.catch(() => null);
}
