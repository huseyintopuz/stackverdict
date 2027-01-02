import type { LLMProvider } from "@stackverdict/llm";
import type { Tool } from "@stackverdict/tools";
import { z } from "zod";
import { createProjectMemory } from "../apps/api/src/memory-tool.js";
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
    const memory = facts && createProjectMemory({ messages, facts });
    const system = buildSystemPrompt(new Date(), { facts });
    const answer = await collectAnswer(llm, { system, messages, tools: [...tools, ...(memory ? [memory.tool] : [])] });
    for (const { id: factId, text, replacesId } of memory?.takeSaved() ?? []) {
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
