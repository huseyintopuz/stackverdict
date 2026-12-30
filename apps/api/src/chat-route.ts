import type { Context, Handler } from "hono";
import { streamSSE } from "hono/streaming";
import type { LLMProvider, LLMTool, StreamChatInput } from "@stackverdict/llm";
import { DOCUMENT_KEY_HEADER, MAX_WEB_SEARCHES_PER_ANSWER, REMAINING_HEADER, USER_KEY_HEADER } from "./constants.js";
import { createDocumentTool } from "./document-tool.js";
import { toOwnerHash } from "./owner-hash.js";
import { buildSystemPrompt } from "./prompts.js";
import { ChatBody, UserApiKey } from "./schemas.js";
import type { AppDeps, DocumentDeps } from "./types.js";

/**
 * POST /chat — streams one answer over SSE (`text` | `tool` | `source` | `passage` → `done` | `error`).
 * With a visitor key: no limit. Without: one free answer is reserved first, or 429.
 */
export function createChatHandler({ llm, createUserProvider, tools, limiter, getVisitorId, documents }: AppDeps): Handler {
  return async (c): Promise<Response> => {
    const parsed = ChatBody.safeParse(await c.req.json().catch((): unknown => null));
    if (!parsed.success) return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
    const documentTool = await findDocumentTool(c.req.header(DOCUMENT_KEY_HEADER), documents);
    const input: AnswerInput = {
      system: buildSystemPrompt(new Date(), Boolean(documentTool)),
      messages: parsed.data.messages,
      tools: documentTool ? [...tools, documentTool] : tools,
      webSearch: { maxUses: MAX_WEB_SEARCHES_PER_ANSWER },
    };

    const rawKey = c.req.header(USER_KEY_HEADER);
    if (rawKey !== undefined) {
      const key = UserApiKey.safeParse(rawKey);
      if (!key.success) return c.json({ error: "invalid_api_key" }, 400);
      return streamAnswer(c, createUserProvider(key.data), input);
    }

    const quota = await limiter.reserve(getVisitorId(c));
    if (quota.status === "limited") {
      c.header("Retry-After", String(quota.retryAfterSeconds));
      return c.json({ error: "free_limit_reached", scope: quota.scope, retryAfterSeconds: quota.retryAfterSeconds }, 429);
    }
    c.header(REMAINING_HEADER, String(quota.remaining));
    return streamAnswer(c, llm, input, quota.release);
  };
}

/** Only for visitors with documents: an extra tool costs tokens on every answer. */
async function findDocumentTool(key: string | undefined, documents: DocumentDeps | undefined): Promise<LLMTool | null> {
  const ownerHash = toOwnerHash(key);
  if (!documents || !ownerHash) return null;
  const titles = (await documents.store.list(ownerHash)).map(({ title }) => title);
  return titles.length ? createDocumentTool(documents, ownerHash, titles) : null;
}

type AnswerInput = Pick<StreamChatInput, "system" | "messages" | "tools" | "webSearch">;

/** Pipes provider events to SSE. `onFailure` runs if the provider errors before any output. */
function streamAnswer(
  c: Context,
  provider: LLMProvider,
  input: AnswerInput,
  onFailure?: () => Promise<void>,
): Response {
  return streamSSE(c, async (stream) => {
    const abort = new AbortController();
    stream.onAbort(() => abort.abort());
    let hasOutput = false;

    for await (const event of provider.streamChat({ ...input, signal: abort.signal })) {
      // A tool call counts too: the tokens for it are already spent.
      if (event.type === "text" || event.type === "tool") hasOutput = true;
      if (event.type === "error" && !hasOutput && !abort.signal.aborted) await onFailure?.();
      await stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
    }
  });
}
