import { runAdrWorkflow } from "@stackverdict/agents";
import type { LLMProvider, Usage } from "@stackverdict/llm";
import type { Tool } from "@stackverdict/tools";
import { MAX_WEB_SEARCHES_PER_ANSWER } from "../apps/api/src/constants.js";
import { collectAnswer, recordUrls } from "./answer.js";
import { buildEvalPrompt } from "./prompts.js";
import type { Answer, Question } from "./types.js";

/** List prices of claude-haiku-5-5 in dollars, for prompts up to 100,000 tokens. */
const PRICES = { inputToken: 0.1 / 1e6, outputToken: 0.5 / 1e6, webSearch: 0.01 };

export function costOf({ inputTokens, outputTokens, webSearches }: Usage): number {
  return inputTokens * PRICES.inputToken + outputTokens * PRICES.outputToken + webSearches * PRICES.webSearch;
}

/** What one step of the workflow wrote, to see where a mistake comes from. */
export interface StepRecord {
  text: string;
  usage: Usage | null;
  latencyMs: number;
}

/** Writes an ADR with the same prompt, tools and search limit as a chat answer gets in `answerQuestion`. */
export async function writeAdr(llm: LLMProvider, question: Question, tools: Tool[]): Promise<Answer & { steps: StepRecord[] }> {
  const returned = new Set<string>();
  const steps: StepRecord[] = [];
  const events = runAdrWorkflow(recordSteps(llm, steps, returned), {
    messages: [{ role: "user", content: buildEvalPrompt(question) }],
    tools: tools.map((tool) => recordUrls(tool, returned)),
    webSearch: { maxUses: MAX_WEB_SEARCHES_PER_ANSWER },
  });
  return { ...(await collectAnswer(events)), returnedUrls: [...returned], steps };
}

/** The workflow does not pass on web sources or the text of its first steps, so they are read here. */
function recordSteps(llm: LLMProvider, steps: StepRecord[], returned: Set<string>): LLMProvider {
  return {
    name: llm.name,
    async *streamChat(input) {
      const step: StepRecord = { text: "", usage: null, latencyMs: 0 };
      steps.push(step);
      for await (const event of llm.streamChat(input)) {
        if (event.type === "text") step.text += event.delta;
        if (event.type === "source") returned.add(event.url);
        if (event.type === "done") Object.assign(step, { usage: event.usage, latencyMs: event.latencyMs });
        yield event;
      }
    },
  };
}
