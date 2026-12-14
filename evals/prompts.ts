import type { Question } from "./types.js";

export const EVAL_INSTRUCTION = "Give a recommendation with trade-offs. Cite sources by URL where you can.";

export function buildEvalPrompt({ question, context }: Question): string {
  const ctx = context ? `\n\nContext:\n${JSON.stringify(context, null, 2)}` : "";
  return `${question}${ctx}\n\n${EVAL_INSTRUCTION}`;
}
