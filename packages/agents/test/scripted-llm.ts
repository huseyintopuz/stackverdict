import type { LLMProvider, StreamChatInput, StreamEvent } from "@stackverdict/llm";
import { COMPARE_PROMPT, PLAN_PROMPT, RESEARCH_PROMPT, WRITE_PROMPT } from "../src/prompts.js";
import type { AdrInput, AdrStep, WorkflowEvent } from "../src/index.js";
import { runAdrWorkflow } from "../src/index.js";

const PROMPTS: Record<AdrStep, string> = { plan: PLAN_PROMPT, research: RESEARCH_PROMPT, compare: COMPARE_PROMPT, write: WRITE_PROMPT };
const STEPS: AdrStep[] = ["plan", "research", "compare", "write"];

/** What a step says: plain text, or its own events. */
export type Script = string | ((input: StreamChatInput) => AsyncIterable<StreamEvent>);

export const PLAN = JSON.stringify({
  title: "Background jobs",
  question: "Which job library fits the API?",
  options: ["Hangfire", "Quartz.NET"],
  constraints: ["two people"],
  criteria: ["What happens to jobs when the server restarts?"],
  research: ["HangfireIO/Hangfire"],
});

const DEFAULTS: Record<AdrStep, Script> = { plan: PLAN, research: "findings", compare: "comparison", write: "## Context\ntext" };

/** Recognizes the step by its prompt and records each request. Every step uses 10 + 1 tokens. */
export function createScripted(scripts: Partial<Record<AdrStep, Script>> = {}) {
  const inputs: Partial<Record<AdrStep, StreamChatInput>> = {};
  const llm: LLMProvider = {
    name: "scripted",
    async *streamChat(input) {
      const step = STEPS.find((name) => input.system?.startsWith(PROMPTS[name]));
      if (!step) throw new Error("Unknown step");
      inputs[step] = input;
      const script = scripts[step] ?? DEFAULTS[step];
      if (typeof script === "string") yield { type: "text", delta: script };
      else yield* script(input);
      const usage = { inputTokens: 10, outputTokens: 1, webSearches: 0 };
      yield { type: "done", usage, model: "scripted", latencyMs: 1, stopReason: step === "write" ? "max_tokens" : "end_turn" };
    },
  };
  return { llm, inputs, prompt: (step: AdrStep): string => inputs[step]?.messages[0]?.content ?? "" };
}

export async function collect(llm: LLMProvider, input: Partial<AdrInput> = {}): Promise<{ events: WorkflowEvent[]; text: string }> {
  const events: WorkflowEvent[] = [];
  const messages = [{ role: "user" as const, content: "Which job library?" }];
  for await (const event of runAdrWorkflow(llm, { messages, now: new Date("2027-01-02T12:00:00Z"), ...input })) events.push(event);
  return { events, text: events.map((event) => (event.type === "text" ? event.delta : "")).join("") };
}

/** The steps' progress as short strings, e.g. "plan:running". */
export function progress(events: WorkflowEvent[]): string[] {
  return events.flatMap((event) => (event.type === "step" ? [`${event.step}:${event.status}`] : []));
}
