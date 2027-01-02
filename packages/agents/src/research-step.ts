import type { LLMTool } from "@stackverdict/llm";
import { STEP_MAX_TOKENS } from "./constants.js";
import { buildBrief, RESEARCH_PROMPT, withDate } from "./prompts.js";
import { runStep } from "./run-step.js";
import { findSourceUrls, SourceList } from "./sources.js";
import type { Step } from "./state.js";

/** The only step with tools. Passes on facts whose sources were really returned by a tool or search. */
export const researchStep: Step = async ({ brief }, { llm, input: { tools = [], webSearch }, now, signal, emit }) => {
  const list = new SourceList();
  let findings = "";
  const request = {
    system: withDate(RESEARCH_PROMPT, now),
    messages: [{ role: "user" as const, content: buildBrief(brief) }],
    maxTokens: STEP_MAX_TOKENS.research,
    tools: tools.map((tool) => watchSources(tool, list)),
    ...(webSearch ? { webSearch } : {}),
    signal,
  };
  const { usage } = await runStep(llm, request, (event) => {
    if (event.type === "text") findings += event.delta;
    if (event.type === "tool") emit(event);
    if (event.type === "source") {
      list.addFound(event.url, event.title);
      // A citation belongs to the text just before it, which does not name the page itself.
      if (!findings.includes(event.url)) findings += ` ${event.url} `;
    }
    if (event.type === "passage") {
      const title = event.page === null ? event.title : `${event.title}, page ${event.page}`;
      const marker = list.use({ url: null, title });
      // Without a quote the findings named the page themselves, and the event comes at the end.
      findings += event.quote === null ? `\n${title}: ${marker}` : ` ${marker} `;
      emit(event);
    }
  });
  const marked = list.mark(findings);
  const { sources } = list;
  return { update: { findings: marked, sources, usage }, detail: sources.length === 1 ? "1 source" : `${sources.length} sources` };
};

function watchSources(tool: LLMTool, list: SourceList): LLMTool {
  return {
    ...tool,
    run: async (input, signal) => {
      const result = await tool.run(input, signal);
      const urls = typeof result === "string" ? findSourceUrls(result) : [];
      for (const url of urls) list.addFound(url, url.replace(/^https?:\/\/(www\.)?/, ""));
      return result;
    },
  };
}
