import type { Question } from "./types.js";

export const EVAL_INSTRUCTION = "Give a recommendation with trade-offs. Cite sources by URL where you can.";

export function buildEvalPrompt({ question, context, document }: Question): string {
  // Asked as a visitor would: the instruction below asks for URLs, which a document does not have.
  if (document) return question;
  const ctx = context ? `\n\nContext:\n${JSON.stringify(context, null, 2)}` : "";
  return `${question}${ctx}\n\n${EVAL_INSTRUCTION}`;
}
