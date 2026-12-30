import Anthropic from "@anthropic-ai/sdk";
import { createAnswerState, namedSources, passageEvent, sourceEvent, type AnswerState } from "./answer-sources.js";
import { ANSWER_TIMEOUT_MS, DEFAULT_MAX_TOKENS, MAX_TOOL_ROUNDS } from "./constants.js";
import { runTool, type ToolOutcome } from "./run-tool.js";
import { withTimeout } from "./signals.js";
import type { LLMProvider, LLMTool, Passage, StreamChatInput, StreamEvent, Usage, WebSearchOptions } from "./types.js";

export interface AnthropicProviderOptions {
  apiKey: string;
  model: string;
  answerTimeoutMs?: number;
}

type ToolEvent = Extract<StreamEvent, { type: "tool" }>;

export class AnthropicProvider implements LLMProvider {
  readonly name = "anthropic";
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly answerTimeoutMs: number;

  constructor({ apiKey, model, answerTimeoutMs = ANSWER_TIMEOUT_MS }: AnthropicProviderOptions) {
    this.client = new Anthropic({ apiKey });
    this.model = model;
    this.answerTimeoutMs = answerTimeoutMs;
  }

  async *streamChat(input: StreamChatInput): AsyncIterable<StreamEvent> {
    const started = Date.now();
    const timeout = AbortSignal.timeout(this.answerTimeoutMs);
    try {
      const { usage, stopReason } = yield* this.runRounds({ ...input, signal: withTimeout(input.signal, timeout) });
      yield { type: "done", model: this.model, latencyMs: Date.now() - started, stopReason, usage };
    } catch (err) {
      if (timeout.aborted && !input.signal?.aborted) {
        yield { type: "error", message: "The answer took too long and was stopped. Please try again." };
        return;
      }
      yield { type: "error", message: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Requests → runs the tools the model asked for → requests again, until it has answered. */
  private async *runRounds(
    input: StreamChatInput,
  ): AsyncGenerator<StreamEvent, { usage: Usage; stopReason: string | null }> {
    const messages: Anthropic.MessageParam[] = [...input.messages];
    const usage: Usage = { inputTokens: 0, outputTokens: 0, webSearches: 0 };
    const state = createAnswerState();

    for (let round = 0; ; round++) {
      const isLast = round === MAX_TOOL_ROUNDS;
      const reply = yield* this.streamRound(input, messages, isLast, state);
      usage.inputTokens += reply.usage.input_tokens;
      usage.outputTokens += reply.usage.output_tokens;
      usage.webSearches += reply.usage.server_tool_use?.web_search_requests ?? 0;

      const { stop_reason: stopReason, content } = reply;
      // Any other stop (max_tokens, refusal, ...) can leave a half-written call: never run it.
      if (isLast || (stopReason !== "tool_use" && stopReason !== "pause_turn")) {
        yield* namedSources(state);
        return { usage, stopReason };
      }

      // Sent back unchanged: the API needs the thinking and tool blocks as they were.
      messages.push({ role: "assistant", content });
      if (stopReason === "tool_use") {
        messages.push({ role: "user", content: yield* runToolCalls(content, input, state) });
        state.needsBreak = true;
      }
    }
  }

  /** One request. Streams its events and returns the full message. */
  private async *streamRound(
    { system, maxTokens = DEFAULT_MAX_TOKENS, tools: ownTools = [], webSearch, signal }: StreamChatInput,
    messages: Anthropic.MessageParam[],
    isLast: boolean,
    state: AnswerState,
  ): AsyncGenerator<StreamEvent, Anthropic.Message> {
    const tools = [...ownTools.map(toAnthropicTool), ...(webSearch ? [toSearchTool(webSearch)] : [])];
    const stream = this.client.messages.stream(
      {
        model: this.model,
        max_tokens: maxTokens,
        ...(system ? { system } : {}),
        ...(tools.length ? { tools } : {}),
        ...(tools.length && isLast ? { tool_choice: { type: "none" as const } } : {}),
        messages,
      },
      { signal },
    );

    for await (const event of stream) {
      if (event.type === "content_block_start") yield* searchEvents(event.content_block, state);
      if (event.type === "content_block_delta") yield* deltaEvents(event.delta, state);
    }
    return stream.finalMessage();
  }
}

function toAnthropicTool({ name, description, inputSchema }: LLMTool): Anthropic.Tool {
  return { name, description, input_schema: inputSchema };
}

/**
 * `max_uses` covers the whole answer, not each request: the API also counts searches from
 * before a paused turn or a tool result, but only for direct calls (ADR 0005).
 */
function toSearchTool({ maxUses }: WebSearchOptions): Anthropic.WebSearchTool20260318 {
  return { type: "web_search_20260318", name: "web_search", max_uses: maxUses, allowed_callers: ["direct"] };
}

/** Anthropic runs the search itself; these events only show its progress. */
function* searchEvents(block: Anthropic.ContentBlock, state: AnswerState): Generator<ToolEvent> {
  if (block.type === "server_tool_use") yield { type: "tool", id: block.id, name: block.name, status: "running" };
  if (block.type !== "web_search_tool_result") return;
  state.needsBreak = true;
  // A failed search is a normal reply whose content is an error object instead of a list.
  const pages = Array.isArray(block.content) ? block.content : null;
  for (const { url, title } of pages ?? []) state.foundPages.set(url, title);
  yield { type: "tool", id: block.tool_use_id, name: "web_search", status: pages ? "done" : "failed" };
}

function* deltaEvents(delta: Anthropic.RawContentBlockDelta, state: AnswerState): Generator<StreamEvent> {
  if (delta.type === "text_delta") {
    const prefix = state.needsBreak && state.text ? "\n\n" : "";
    state.needsBreak = false;
    state.text += prefix + delta.text;
    yield { type: "text", delta: prefix + delta.text };
  }
  if (delta.type === "citations_delta" && delta.citation.type === "web_search_result_location") {
    yield* sourceEvent(delta.citation.url, delta.citation.title, state);
  }
  if (delta.type === "citations_delta" && delta.citation.type === "search_result_location") {
    yield* passageEvent(delta.citation.source, { quote: delta.citation.cited_text, excerpt: null }, state);
  }
}

/** Runs one round's calls in parallel. All results go back in a single user message. */
async function* runToolCalls(
  content: Anthropic.ContentBlock[],
  { tools = [], signal }: StreamChatInput,
  state: AnswerState,
): AsyncGenerator<ToolEvent, Anthropic.ToolResultBlockParam[]> {
  const calls = content.filter((block): block is Anthropic.ToolUseBlock => block.type === "tool_use");
  for (const { id, name } of calls) yield { type: "tool", id, name, status: "running" };

  const outcomes = await Promise.all(
    calls.map(async (call) => ({
      call,
      outcome: await runTool(tools.find((tool) => tool.name === call.name), call.input, signal),
    })),
  );
  for (const { call, outcome } of outcomes) {
    yield { type: "tool", id: call.id, name: call.name, status: outcome.failed ? "failed" : "done" };
  }
  for (const { content } of outcomes.map(({ outcome }) => outcome)) {
    if (typeof content !== "string") for (const passage of content) state.foundPassages.set(passage.id, passage);
  }
  return outcomes.map(({ call, outcome }) => toToolResult(call.id, outcome));
}

function toToolResult(id: string, { content, failed }: ToolOutcome): Anthropic.ToolResultBlockParam {
  const blocks = typeof content === "string" ? content : content.map(toSearchResult);
  return {
    type: "tool_result",
    tool_use_id: id,
    content: blocks.length ? blocks : "Nothing found.",
    ...(failed ? { is_error: true } : {}),
  };
}

/** As a search result the model cites the passage itself, so the page is never the model's guess. */
function toSearchResult({ id, title, page, pieces }: Passage): Anthropic.SearchResultBlockParam {
  return {
    type: "search_result",
    source: id,
    title: page === null ? title : `${title}, page ${page}`,
    content: pieces.map((text) => ({ type: "text", text })),
    citations: { enabled: true },
  };
}
