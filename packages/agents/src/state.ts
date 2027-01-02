import { Annotation } from "@langchain/langgraph";
import type { LLMProvider, Usage } from "@stackverdict/llm";
import { addUsage, NO_USAGE } from "./run-step.js";
import type { AdrInput, Brief, Source, WorkflowEvent } from "./types.js";

/** What the steps hand to each other. Each step returns only the fields it fills. */
export const AdrState = Annotation.Root({
  brief: Annotation<Brief>,
  /** Facts with markers like [S1] instead of URLs. */
  findings: Annotation<string>,
  sources: Annotation<Source[]>,
  comparison: Annotation<string>,
  /** Summed over all steps. */
  usage: Annotation<Usage>({ reducer: addUsage, default: () => NO_USAGE }),
  /** Of the last step: "max_tokens" means the ADR was cut off. */
  stopReason: Annotation<string | null>,
  model: Annotation<string>,
});

export type AdrStateValue = typeof AdrState.State;

/** What every step can use besides the state. */
export interface StepContext {
  llm: LLMProvider;
  input: AdrInput;
  now: Date;
  signal: AbortSignal;
  emit: (event: WorkflowEvent) => void;
}

export interface StepResult {
  update: Partial<AdrStateValue>;
  /** Shown next to the finished step. */
  detail: string | null;
}

export type Step = (state: AdrStateValue, context: StepContext) => Promise<StepResult>;
