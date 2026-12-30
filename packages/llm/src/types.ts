export type Role = "user" | "assistant";

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  /** Web searches billed on top of the tokens. */
  webSearches: number;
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
  run: (input: unknown, signal: AbortSignal) => Promise<string | Passage[]>;
}

/** Part of a document found by a tool. The model can cite it, and the citation keeps its page. */
export interface Passage {
  /** Unique within the document store. */
  id: string;
  title: string;
  /** 1-based; null for files without pages. */
  page: number | null;
  /** The text in citable pieces (e.g. sentences), in order. A citation covers whole pieces. */
  pieces: string[];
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
  /** A web page the answer cites. Sent once per URL, always http(s). */
  | { type: "source"; url: string; title: string }
  /**
   * A page of an uploaded document the answer cites, sent once. `quote` is what the model cited. If it
   * only named the page, `excerpt` is the best matching text we found there: our pick, not a citation.
   */
  | { type: "passage"; title: string; page: number | null; quote: string | null; excerpt: string | null }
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

export interface WebSearchOptions {
  /** Most searches per answer. Each one is billed. */
  maxUses: number;
}

export interface StreamChatInput {
  system?: string;
  messages: ChatMessage[];
  /** Per request, not per answer. */
  maxTokens?: number;
  tools?: LLMTool[];
  /** Lets the model search the web with the vendor's own search. Off when omitted. */
  webSearch?: WebSearchOptions;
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
