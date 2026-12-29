import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_MAX_TOKENS, MAX_TOOL_ROUNDS } from "./constants.js";
import { runTool, type ToolOutcome } from "./run-tool.js";
import type { LLMProvider, LLMTool, StreamChatInput, StreamEvent, Usage } from "./types.js";

export interface AnthropicProviderOptions {
  apiKey: string;
  model: string;
}

type TextEvent = Extract<StreamEvent, { type: "text" }>;
type ToolEvent = Extract<StreamEvent, { type: "tool" }>;

export class AnthropicProvider implements LLMProvider {
  readonly name = "anthropic";
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(opts: AnthropicProviderOptions) {
    this.client = new Anthropic({ apiKey: opts.apiKey });
    this.model = opts.model;
  }

  async *streamChat(input: StreamChatInput): AsyncIterable<StreamEvent> {
    const started = Date.now();
    try {
      const { usage, stopReason } = yield* this.runRounds(input);
      yield { type: "done", model: this.model, latencyMs: Date.now() - started, stopReason, usage };
    } catch (err) {
      yield { type: "error", message: err instanceof Error ? err.message : String(err) };
    }
  }

  /** Requests → runs the tools the model asked for → requests again, until it has answered. */
  private async *runRounds(
    input: StreamChatInput,
  ): AsyncGenerator<StreamEvent, { usage: Usage; stopReason: string | null }> {
    const messages: Anthropic.MessageParam[] = [...input.messages];
    const usage: Usage = { inputTokens: 0, outputTokens: 0 };
    let separator = "";

    for (let round = 0; ; round++) {
      const isLast = round === MAX_TOOL_ROUNDS;
      const reply = yield* this.streamRound(input, messages, isLast, separator);
      usage.inputTokens += reply.usage.input_tokens;
      usage.outputTokens += reply.usage.output_tokens;

      const { stop_reason: stopReason, content } = reply;
      // Any other stop (max_tokens, refusal, ...) can leave a half-written call: never run it.
      if (isLast || (stopReason !== "tool_use" && stopReason !== "pause_turn")) return { usage, stopReason };

      // Sent back unchanged: the API needs the thinking and tool blocks as they were.
      messages.push({ role: "assistant", content });
      if (stopReason === "tool_use") {
        messages.push({ role: "user", content: yield* runToolCalls(content, input) });
        separator = content.some((block) => block.type === "text") ? "\n\n" : separator;
      }
    }
  }

  /** One request. Streams its text (after `separator`, if any) and returns the full message. */
  private async *streamRound(
    { system, maxTokens = DEFAULT_MAX_TOKENS, tools = [], signal }: StreamChatInput,
    messages: Anthropic.MessageParam[],
    isLast: boolean,
    separator: string,
  ): AsyncGenerator<TextEvent, Anthropic.Message> {
    const stream = this.client.messages.stream(
      {
        model: this.model,
        max_tokens: maxTokens,
        ...(system ? { system } : {}),
        ...(tools.length ? { tools: tools.map(toAnthropicTool) } : {}),
        ...(tools.length && isLast ? { tool_choice: { type: "none" as const } } : {}),
        messages,
      },
      { signal },
    );

    let prefix = separator;
    for await (const event of stream) {
      if (event.type !== "content_block_delta" || event.delta.type !== "text_delta") continue;
      yield { type: "text", delta: prefix + event.delta.text };
      prefix = "";
    }
    return stream.finalMessage();
  }
}

function toAnthropicTool({ name, description, inputSchema }: LLMTool): Anthropic.Tool {
  return { name, description, input_schema: inputSchema };
}

/** Runs one round's calls in parallel. All results go back in a single user message. */
async function* runToolCalls(
  content: Anthropic.ContentBlock[],
  { tools = [], signal }: StreamChatInput,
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
  return outcomes.map(({ call, outcome }) => toToolResult(call.id, outcome));
}

function toToolResult(id: string, { content, failed }: ToolOutcome): Anthropic.ToolResultBlockParam {
  return { type: "tool_result", tool_use_id: id, content, ...(failed ? { is_error: true } : {}) };
}
