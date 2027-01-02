import { parseBrief } from "./brief.js";
import { STEP_MAX_TOKENS } from "./constants.js";
import { buildConversation, PLAN_PROMPT, withDate } from "./prompts.js";
import { runStep } from "./run-step.js";
import type { Step } from "./state.js";

/** Turns the conversation into one question with its options and a list of things to look up. */
export const planStep: Step = async (_state, { llm, input: { messages, facts = [] }, now, signal }) => {
  const { text, usage } = await runStep(llm, {
    system: withDate(PLAN_PROMPT, now),
    messages: [{ role: "user", content: buildConversation(messages, facts) }],
    maxTokens: STEP_MAX_TOKENS.plan,
    signal,
  });
  const brief = parseBrief(text, messages, facts);
  return { update: { brief, usage }, detail: brief.options.join(" · ") || null };
};
