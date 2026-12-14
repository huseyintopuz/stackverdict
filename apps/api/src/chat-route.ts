import type { Context, Handler } from "hono";
import { streamSSE } from "hono/streaming";
import type { ChatMessage, LLMProvider } from "@stackverdict/llm";
import { REMAINING_HEADER, USER_KEY_HEADER } from "./constants.js";
import { SYSTEM_PROMPT } from "./prompts.js";
import { ChatBody, UserApiKey } from "./schemas.js";
import type { AppDeps } from "./types.js";

/**
 * POST /chat — streams one answer over SSE (`text` → `done` | `error`).
 * With a visitor key: no limit. Without: one free answer is reserved first, or 429.
 */
export function createChatHandler({ llm, createUserProvider, limiter, getVisitorId }: AppDeps): Handler {
  return async (c): Promise<Response> => {
    const parsed = ChatBody.safeParse(await c.req.json().catch((): unknown => null));
    if (!parsed.success) return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
    const { messages } = parsed.data;

    const rawKey = c.req.header(USER_KEY_HEADER);
    if (rawKey !== undefined) {
      const key = UserApiKey.safeParse(rawKey);
      if (!key.success) return c.json({ error: "invalid_api_key" }, 400);
      return streamAnswer(c, createUserProvider(key.data), messages);
    }

    const quota = await limiter.reserve(getVisitorId(c));
    if (quota.status === "limited") {
      c.header("Retry-After", String(quota.retryAfterSeconds));
      return c.json({ error: "free_limit_reached", scope: quota.scope, retryAfterSeconds: quota.retryAfterSeconds }, 429);
    }
    c.header(REMAINING_HEADER, String(quota.remaining));
    return streamAnswer(c, llm, messages, quota.release);
  };
}

/** Pipes provider events to SSE. `onFailure` runs if the provider errors before any text. */
function streamAnswer(
  c: Context,
  provider: LLMProvider,
  messages: ChatMessage[],
  onFailure?: () => Promise<void>,
): Response {
  return streamSSE(c, async (stream) => {
    const abort = new AbortController();
    stream.onAbort(() => abort.abort());
    let sentText = false;

    for await (const event of provider.streamChat({ system: SYSTEM_PROMPT, messages, signal: abort.signal })) {
      if (event.type === "text") sentText = true;
      if (event.type === "error" && !sentText && !abort.signal.aborted) await onFailure?.();
      await stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
    }
  });
}
