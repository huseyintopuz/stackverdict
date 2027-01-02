import type { Context } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import type { LLMProvider, StreamChatInput, Usage } from "@stackverdict/llm";
import { MEMORY_TIMEOUT_MS } from "./constants.js";
import { findNewFacts } from "./project-memory.js";
import type { ChatBody } from "./schemas.js";
import type { ChatEvent } from "./types.js";

export type AnswerInput = Pick<StreamChatInput, "system" | "messages" | "tools" | "webSearch">;

interface AnswerOptions {
  body: ChatBody;
  /** Runs if the provider errors before any output. */
  onFailure?: () => Promise<void>;
}

/** Pipes provider events to SSE. Facts about the project are looked for at the same time. */
export function streamAnswer(c: Context, provider: LLMProvider, input: AnswerInput, { body, onFailure }: AnswerOptions): Response {
  return streamSSE(c, async (stream) => {
    const abort = new AbortController();
    stream.onAbort(() => abort.abort());
    const remembering = body.facts ? sendNewFacts(stream, provider, body, abort.signal) : undefined;
    let hasOutput = false;

    for await (const event of provider.streamChat({ ...input, signal: abort.signal })) {
      // A tool call counts too: the tokens for it are already spent.
      if (event.type === "text" || event.type === "tool") hasOutput = true;
      if (event.type === "error" && !hasOutput && !abort.signal.aborted) await onFailure?.();
      // The browser shows what the whole answer used, so both requests have to be finished.
      const usage = event.type === "done" ? addUsage(event.usage, await remembering) : undefined;
      await send(stream, event.type === "done" && usage ? { ...event, usage } : event);
    }
    await remembering;
  });
}

/** Sends each fact as soon as it is found and returns what the request used. */
async function sendNewFacts(stream: SSEStreamingApi, provider: LLMProvider, body: ChatBody, signal: AbortSignal): Promise<Usage> {
  const abort = new AbortController();
  const stop = (): void => abort.abort();
  const timer = setTimeout(stop, MEMORY_TIMEOUT_MS);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const { facts, usage } = await findNewFacts(provider, body, abort.signal);
    for (const fact of facts) await send(stream, fact);
    return usage;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

async function send(stream: SSEStreamingApi, event: ChatEvent): Promise<void> {
  await stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
}

function addUsage(a: Usage, b: Usage | undefined): Usage {
  return {
    inputTokens: a.inputTokens + (b?.inputTokens ?? 0),
    outputTokens: a.outputTokens + (b?.outputTokens ?? 0),
    webSearches: a.webSearches + (b?.webSearches ?? 0),
  };
}
