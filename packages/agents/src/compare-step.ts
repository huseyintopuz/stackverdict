import { STEP_MAX_TOKENS } from "./constants.js";
import { buildBrief, buildFindings, COMPARE_PROMPT, withDate } from "./prompts.js";
import { runStep } from "./run-step.js";
import type { Step } from "./state.js";

/** Weighs the options against each other, from the findings only. */
export const compareStep: Step = async ({ brief, findings, sources }, { llm, now, signal }) => {
  const { text, usage } = await runStep(llm, {
    system: withDate(COMPARE_PROMPT, now),
    messages: [{ role: "user", content: `${buildBrief(brief)}\n\n${buildFindings(findings, sources)}` }],
    maxTokens: STEP_MAX_TOKENS.compare,
    signal,
  });
  return { update: { comparison: text, usage }, detail: null };
};
