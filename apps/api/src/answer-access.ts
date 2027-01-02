import type { Context } from "hono";
import type { LLMProvider } from "@stackverdict/llm";
import { REMAINING_HEADER, USER_KEY_HEADER } from "./constants.js";
import { UserApiKey } from "./schemas.js";
import type { AppDeps } from "./types.js";

export interface OpenAccess {
  status: "open";
  provider: LLMProvider;
  /** Gives the free answers back; nothing to give back with a visitor key. */
  release: () => Promise<void>;
}

type Access = OpenAccess | { status: "refused"; response: Response };
type AccessDeps = Pick<AppDeps, "llm" | "createUserProvider" | "limiter" | "getVisitorId">;

/**
 * Every route that calls the model goes through here (spend guard, ADR 0003). With a visitor key: no
 * limit. Without: `cost` free answers are reserved first, or the request is refused with 429.
 */
export async function openAccess(c: Context, { llm, createUserProvider, limiter, getVisitorId }: AccessDeps, cost: number): Promise<Access> {
  const rawKey = c.req.header(USER_KEY_HEADER);
  if (rawKey !== undefined) {
    const key = UserApiKey.safeParse(rawKey);
    if (!key.success) return { status: "refused", response: c.json({ error: "invalid_api_key" }, 400) };
    return { status: "open", provider: createUserProvider(key.data), release: async () => {} };
  }

  const quota = await limiter.reserve(getVisitorId(c), cost);
  if (quota.status === "limited") {
    const { scope, remaining, retryAfterSeconds } = quota;
    c.header("Retry-After", String(retryAfterSeconds));
    const body = { error: "free_limit_reached", scope, remaining, needed: cost, retryAfterSeconds };
    return { status: "refused", response: c.json(body, 429) };
  }
  c.header(REMAINING_HEADER, String(quota.remaining));
  return { status: "open", provider: llm, release: quota.release };
}
