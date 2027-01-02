import type { Context } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import type { LLMProvider, Usage } from "@stackverdict/llm";
import type { OpenAccess } from "./answer-access.js";
import { MEMORY_TIMEOUT_MS } from "./constants.js";
import { findNewFacts } from "./project-memory.js";
import type { ChatBody } from "./schemas.js";
import type { ChatEvent } from "./types.js";

/** Starts the answer. Must end soon after the signal stops it. */
type Answer = (signal: AbortSignal) => AsyncIterable<ChatEvent>;

interface AnswerOptions {
  body: ChatBody;
  /** Free answers are given back if it fails before any output. */
  access: OpenAccess;
}

/** Pipes the events of a chat answer or an ADR to SSE. Facts about the project are looked for at the same time. */
export function streamAnswer(c: Context, answer: Answer, { body, access }: AnswerOptions): Response {
  return streamSSE(c, async (stream) => {
    const abort = new AbortController();
    stream.onAbort(() => abort.abort());
    const remembering = body.facts ? sendNewFacts(stream, access.provider, body, abort.signal) : undefined;
    let hasOutput = false;

    for await (const event of answer(abort.signal)) {
      if (isOutput(event)) hasOutput = true;
      if (event.type === "error" && !hasOutput && !abort.signal.aborted) await access.release();
      // The browser shows what the whole answer used, so both requests have to be finished.
      const usage = event.type === "done" ? addUsage(event.usage, await remembering) : undefined;
      await send(stream, event.type === "done" && usage ? { ...event, usage } : event);
    }
    await remembering;
  });
}

/** A tool call or a finished step counts too: the tokens for it are already spent. */
function isOutput(event: ChatEvent): boolean {
  return event.type === "text" || event.type === "tool" || (event.type === "step" && event.status === "done");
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
