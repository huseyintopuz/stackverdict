export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

/**
 * A read-only function the model may call. Packages that define tools match this shape
 * structurally, so they do not need to import this package.
 */
export interface LLMTool {
  name: string;
  description: string;
  /** JSON Schema of the input object. */
  inputSchema: LLMToolSchema;
  /** Must validate `input` itself: it is model output. May throw; the model sees the error. */
  run: (input: unknown, signal: AbortSignal) => Promise<string>;
}

export interface LLMToolSchema {
  type: "object";
  properties?: Record<string, unknown>;
  required?: string[];
  [key: string]: unknown;
}

export type ToolStatus = "running" | "done" | "failed";

/** Events a provider streams back. Kept provider-agnostic on purpose. */
export type StreamEvent =
  | { type: "text"; delta: string }
  /** `id` is the same for the running event and its done/failed event. */
  | { type: "tool"; id: string; name: string; status: ToolStatus }
  | {
      type: "done";
      /** Summed over every request the answer needed (one per tool round). */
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
  /** Per request, not per answer. */
  maxTokens?: number;
  tools?: LLMTool[];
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
