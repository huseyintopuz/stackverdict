import type { LLMProvider } from "@stackverdict/llm";
import { z } from "zod";
import { collectAnswer } from "./answer.js";
import { buildJudgeMessage, JUDGE_PROMPT } from "./prompts.js";
import { isQuoted, toReadable } from "./quote.js";
import type { Decision, Question, Verdict } from "./types.js";

const JUDGE_MAX_TOKENS = 4096;

const Quote = z.string().nullish().transform((quote) => quote ?? "");
const Reply = z.object({
  points: z.array(z.object({ quote: Quote, covered: z.boolean() })),
  red_flags: z.array(z.object({ quote: Quote, asserted: z.boolean() })).default([]),
});

/** Grades one answer. A "yes" counts only when its quote is in the answer, so the judge cannot make one up. */
export async function judgeAnswer(llm: LLMProvider, question: Question, answer: string): Promise<Verdict> {
  const messages = [{ role: "user" as const, content: buildJudgeMessage(question, toReadable(answer)) }];
  const { text, usage, error } = await collectAnswer(llm.streamChat({ system: JUDGE_PROMPT, messages, maxTokens: JUDGE_MAX_TOKENS }));
  const failed = (message: string): Verdict => ({ points: [], redFlags: [], usage, error: message });
  if (error) return failed(error);
  const reply = parseReply(text);
  if (!reply) return failed("The judge did not reply with the expected JSON.");
  if (reply.points.length !== question.must_cover.length || reply.red_flags.length !== question.red_flags.length) {
    return failed("The judge skipped or added list items.");
  }
  return {
    points: reply.points.map(({ quote, covered }) => decide(covered, quote, answer)),
    redFlags: reply.red_flags.map(({ quote, asserted }) => decide(asserted, quote, answer)),
    usage,
  };
}

function decide(saidYes: boolean, quote: string, answer: string): Decision {
  const isProven = saidYes && isQuoted(quote, answer);
  return { yes: isProven, quote, unproven: saidYes && !isProven };
}

function parseReply(text: string): z.infer<typeof Reply> | null {
  try {
    // Models like to wrap JSON in a code fence.
    return Reply.parse(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
  } catch {
    return null;
  }
}
