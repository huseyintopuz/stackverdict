export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

/** Events a provider streams back. Kept provider-agnostic on purpose. */
export type StreamEvent =
  | { type: "text"; delta: string }
  | {
      type: "done";
      usage: Usage;
      model: string;
      latencyMs: number;
      /** "end_turn", "max_tokens", ... — max_tokens means the answer was cut off. */
      stopReason: string | null;
    }
  | { type: "error"; message: string };

export interface StreamChatInput {
  system?: string;
  messages: ChatMessage[];
  maxTokens?: number;
  signal?: AbortSignal;
}

/**
 * Thin seam between the app and any LLM vendor.
 * Swapping providers must not touch API routes or agents.
 */
export interface LLMProvider {
  readonly name: string;
  streamChat(input: StreamChatInput): AsyncIterable<StreamEvent>;
}
