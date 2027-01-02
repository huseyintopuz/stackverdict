import { STEP_MAX_TOKENS } from "./constants.js";
import { buildBrief, buildComparison, buildFindings, toDay, withDate, WRITE_PROMPT } from "./prompts.js";
import { runStep } from "./run-step.js";
import { CitationWriter } from "./sources.js";
import type { Step } from "./state.js";

/** Streams the ADR line by line. Code writes its head, links and source list. */
export const writeStep: Step = async ({ brief, findings, sources, comparison }, { llm, now, signal, emit }) => {
  const citations = new CitationWriter(sources);
  const write = (delta: string): void => emit({ type: "text", delta });
  const head = `# ${citations.link(brief.title)}\n\n- Status: proposed\n- Date: ${toDay(now)}\n\n`;
  const notes = [buildBrief(brief), buildFindings(findings, sources), buildComparison(comparison)];
  const request = {
    system: withDate(WRITE_PROMPT, now),
    messages: [{ role: "user" as const, content: notes.join("\n\n") }],
    maxTokens: STEP_MAX_TOKENS.write,
    signal,
  };

  let rest = head;
  const { usage, model, stopReason } = await runStep(llm, request, (event) => {
    if (event.type !== "text") return;
    rest += event.delta;
    const end = rest.lastIndexOf("\n") + 1;
    if (!end) return;
    write(citations.link(rest.slice(0, end)));
    rest = rest.slice(end);
  });
  const lastLine = citations.link(rest).trimEnd();
  write(`${lastLine && `${lastLine}\n`}\n## Sources\n\n${citations.list()}\n`);
  return { update: { usage, model, stopReason }, detail: null };
};
