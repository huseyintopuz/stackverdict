import type { WorkflowEvent } from "@stackverdict/agents";
import type { LLMProvider, LLMTool, StreamChatInput, StreamEvent } from "@stackverdict/llm";
import type { Tool } from "@stackverdict/tools";
import { MAX_WEB_SEARCHES_PER_ANSWER } from "../apps/api/src/constants.js";
import { buildSystemPrompt } from "../apps/api/src/prompts.js";
import { extractUrls } from "./links.js";
import { buildEvalPrompt } from "./prompts.js";
import type { Answer, Question } from "./types.js";

/** Eval answers are long; well above the provider default so none are cut off. */
const EVAL_MAX_TOKENS = 8192;

/**
 * Asks one question. With `tools` it gets the same prompt, tools and search limit as the live API,
 * and with `documentTool` what the live API adds for a visitor with documents. Web search can be left out: it is most of
 * the cost, and its results change from day to day.
 */
export async function answerQuestion(
  llm: LLMProvider,
  question: Question,
  tools?: Tool[],
  documentTool?: LLMTool,
  { webSearch = true }: { webSearch?: boolean } = {},
): Promise<Answer> {
  const returned = new Set<string>();
  const input: StreamChatInput = {
    messages: [{ role: "user", content: buildEvalPrompt(question) }],
    maxTokens: EVAL_MAX_TOKENS,
    ...(tools && {
      system: buildSystemPrompt(new Date(), { hasDocuments: Boolean(documentTool) }),
      tools: [...tools.map((tool) => recordUrls(tool, returned)), ...(documentTool ? [documentTool] : [])],
      ...(webSearch && { webSearch: { maxUses: MAX_WEB_SEARCHES_PER_ANSWER } }),
    }),
  };
  return { ...(await collectAnswer(llm.streamChat(input), returned)), returnedUrls: [...returned] };
}

/** Reads the events of an answer or an ADR to the end. URLs of web sources are added to `returned`. */
export async function collectAnswer(
  events: AsyncIterable<StreamEvent | WorkflowEvent>,
  returned = new Set<string>(),
): Promise<Omit<Answer, "returnedUrls">> {
  const answer: Omit<Answer, "returnedUrls"> = {
    text: "",
    usage: { inputTokens: 0, outputTokens: 0, webSearches: 0 },
    latencyMs: 0,
    stopReason: null,
    toolCalls: [],
    citedPages: [],
  };

  for await (const event of events) {
    if (event.type === "text") answer.text += event.delta;
    if (event.type === "tool" && event.status !== "running") answer.toolCalls.push(`${event.name}:${event.status}`);
    if (event.type === "source") returned.add(event.url);
    if (event.type === "passage" && event.page !== null) answer.citedPages.push(event.page);
    if (event.type === "error") answer.error = event.message;
    if (event.type === "done") {
      Object.assign(answer, { usage: event.usage, latencyMs: event.latencyMs, stopReason: event.stopReason });
    }
  }
  return answer;
}

export function recordUrls(tool: Tool, returned: Set<string>): Tool {
  return {
    ...tool,
    run: async (input, signal) => {
      const output = await tool.run(input, signal);
      for (const url of extractUrls(output)) returned.add(url);
      return output;
    },
  };
}
