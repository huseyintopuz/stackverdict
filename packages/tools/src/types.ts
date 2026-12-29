/** Matches `LLMTool` in packages/llm structurally (packages do not import each other). */
export interface Tool {
  name: string;
  description: string;
  inputSchema: ToolInputSchema;
  run: (input: unknown, signal: AbortSignal) => Promise<string>;
}

export interface ToolInputSchema {
  type: "object";
  [key: string]: unknown;
}

export interface ToolsConfig {
  /** Read-only token. Without it GitHub allows 60 requests per hour per IP. */
  githubToken?: string;
  /** Replaced in tests. */
  fetch?: typeof fetch;
}

/** GETs a URL and returns its JSON. Throws HttpError on a non-2xx status. */
export type GetJson = (url: string, signal: AbortSignal) => Promise<unknown>;
