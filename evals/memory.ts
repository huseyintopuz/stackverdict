import type { LLMProvider, Usage } from "@stackverdict/llm";
import type { Tool } from "@stackverdict/tools";
import { z } from "zod";
import { findNewFacts } from "../apps/api/src/project-memory.js";
import { MEMORY_TIMEOUT_MS } from "../apps/api/src/constants.js";
import { buildSystemPrompt } from "../apps/api/src/prompts.js";
import type { ProjectFact } from "../apps/api/src/schemas.js";
import { collectAnswer } from "./answer.js";
import { matchesExpected } from "./expected.js";
import type { Answer } from "./types.js";

export const Scenario = z
  .object({
    id: z.string(),
    category: z.string(),
    say: z.array(z.string()).min(1),
    question: z.string().optional(),
    expected: z.object({ any_of: z.array(z.string()).min(1) }).strict().optional(),
    saved: z.array(z.string()).default([]),
    not_saved: z.array(z.string()).default([]),
  })
  .strict()
  .refine(({ question, expected }) => Boolean(question) === Boolean(expected), "question and expected belong together");
export type Scenario = z.infer<typeof Scenario>;

export interface Turn extends Omit<Answer, "returnedUrls"> {
  message: string;
  /** What is remembered after this turn; null without memory. */
  facts: string[] | null;
}

export interface ScenarioResult {
  id: string;
  category: string;
  turns: Turn[];
  /** The last answer used the expected fact; null when nothing is asked. */
  usedFact: boolean | null;
  /** Expected facts that were not saved, and saved ones that should not have been. */
  missing: string[];
  unwanted: string[];
}

/**
 * Every message starts a new conversation, like "New chat" in the app. Without memory only the question
 * is asked, as the app did before. Web search is off to keep the cost down; npm and GitHub stay on.
 */
export async function runScenario(llm: LLMProvider, scenario: Scenario, tools: Tool[], useMemory: boolean): Promise<ScenarioResult> {
  const { id, category, say, question, expected, saved, not_saved: notSaved } = scenario;
  const turns: Turn[] = [];
  let facts: ProjectFact[] | undefined = useMemory ? [] : undefined;
  for (const message of [...(useMemory ? say : []), ...(question ? [question] : [])]) {
    const messages = [{ role: "user" as const, content: message }];
    const system = buildSystemPrompt(new Date(), { facts });
    const [answer, found] = await Promise.all([
      collectAnswer(llm.streamChat({ system, messages, tools })),
      facts && findNewFacts(llm, { messages, facts }, AbortSignal.timeout(MEMORY_TIMEOUT_MS)),
    ]);
    answer.usage.inputTokens += found?.usage.inputTokens ?? 0;
    answer.usage.outputTokens += found?.usage.outputTokens ?? 0;
    for (const { id: factId, text, replacesId } of found?.facts ?? []) {
      facts = [...(facts ?? []).filter((fact) => fact.id !== replacesId), { id: factId, text }];
    }
    turns.push({ message, ...answer, facts: facts?.map(({ text }) => text) ?? null });
  }
  const remembered = (turn: Turn | undefined): string => turn?.facts?.join("\n") ?? "";
  return {
    id,
    category,
    turns,
    usedFact: expected ? matchesExpected(turns.at(-1)?.text ?? "", { values: expected.any_of, needsAll: false }) : null,
    missing: useMemory ? saved.filter((text) => !turns.some((turn) => remembered(turn).includes(text))) : [],
    unwanted: notSaved.filter((text) => remembered(turns.at(-1)).includes(text)),
  };
}

export interface SavingResult {
  id: string;
  message: string;
  /** One entry per try: the facts that were saved. */
  tries: string[][];
  /** Tries that saved all they should and nothing they should not. */
  right: number;
  usage: Usage;
}

/** Looks for facts in one message again and again, without answering it: saving has to work every time. */
export async function repeatSaving(llm: LLMProvider, { id, saved, not_saved: notSaved }: Scenario, message: string, times: number): Promise<SavingResult> {
  const expected = saved.filter((text) => message.includes(text));
  // A fact that a later conversation replaces is still right to save here.
  const unwanted = notSaved.filter((text) => !expected.includes(text));
  const result: SavingResult = { id, message, tries: [], right: 0, usage: { inputTokens: 0, outputTokens: 0, webSearches: 0 } };
  for (let i = 0; i < times; i++) {
    const body = { messages: [{ role: "user" as const, content: message }], facts: [] };
    const { facts, usage } = await findNewFacts(llm, body, AbortSignal.timeout(MEMORY_TIMEOUT_MS));
    const texts = facts.map(({ text }) => text);
    const all = texts.join("\n");
    result.tries.push(texts);
    if (expected.every((text) => all.includes(text)) && !unwanted.some((text) => all.includes(text))) result.right++;
    result.usage.inputTokens += usage.inputTokens;
    result.usage.outputTokens += usage.outputTokens;
  }
  return result;
}
