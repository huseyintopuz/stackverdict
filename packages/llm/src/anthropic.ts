import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_MAX_TOKENS } from "./constants.js";
import type { LLMProvider, StreamChatInput, StreamEvent } from "./types.js";

export interface AnthropicProviderOptions {
  apiKey: string;
  model: string;
}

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
    let inputTokens = 0;
    let outputTokens = 0;
    let stopReason: string | null = null;

    try {
      const stream = await this.client.messages.create(
        {
          model: this.model,
          max_tokens: input.maxTokens ?? DEFAULT_MAX_TOKENS,
          ...(input.system ? { system: input.system } : {}),
          messages: input.messages,
          stream: true,
        },
        { signal: input.signal },
      );

      for await (const event of stream) {
        if (event.type === "message_start") {
          inputTokens = event.message.usage.input_tokens;
        } else if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { type: "text", delta: event.delta.text };
        } else if (event.type === "message_delta") {
          outputTokens = event.usage.output_tokens;
          stopReason = event.delta.stop_reason ?? stopReason;
        }
      }

      yield {
        type: "done",
        model: this.model,
        latencyMs: Date.now() - started,
        stopReason,
        usage: { inputTokens, outputTokens },
      };
    } catch (err) {
      yield { type: "error", message: err instanceof Error ? err.message : String(err) };
    }
  }
}
