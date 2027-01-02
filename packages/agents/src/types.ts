import type { ChatMessage, LLMTool, StreamEvent, ToolStatus, Usage, WebSearchOptions } from "@stackverdict/llm";

export type AdrStep = "plan" | "research" | "compare" | "write";

/** Progress of one step. `detail` is a short result to show, e.g. the options that will be compared. */
export interface StepEvent {
  type: "step";
  step: AdrStep;
  status: ToolStatus;
  detail: string | null;
}

/** `text` is the ADR itself, in Markdown. Its links are already in the text, so there are no `source` events. */
export type WorkflowEvent = StepEvent | Exclude<StreamEvent, { type: "source" }>;

export interface AdrInput {
  /** The conversation that leads to the decision; the last message is the user's. */
  messages: ChatMessage[];
  /** What is known about the user's project, oldest first. */
  facts?: string[];
  /** Offered to the research step only. */
  tools?: LLMTool[];
  webSearch?: WebSearchOptions;
  signal?: AbortSignal;
  /** Replaced in tests. */
  now?: Date;
  timeoutMs?: number;
}

/** What the plan step decides. */
export interface Brief {
  title: string;
  question: string;
  options: string[];
  constraints: string[];
  /** The questions that decide it. */
  criteria: string[];
  /** What has to be looked up. */
  research: string[];
}

/** Something a tool or search really returned. `url` is null for a page of an uploaded document. */
export interface Source {
  title: string;
  url: string | null;
}

/** What one model call produced. */
export interface StepReply {
  text: string;
  usage: Usage;
  model: string;
  stopReason: string | null;
}
