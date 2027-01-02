import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { LLMTool } from "@stackverdict/llm";
import { MAX_FACT_CHARS, MAX_FACTS, MEMORY_TOOL_NAME, MIN_FACT_CHARS } from "./constants.js";
import type { ChatBody, ProjectFact } from "./schemas.js";
import type { FactEvent } from "./types.js";

const MEMORY_TOOL_DESCRIPTION = `Saves lasting facts about the user's project, in the user's own words. Later conversations know
only what was saved here. Call it first whenever the latest message contains a statement like "we use X", "we moved to Y",
"there are N of us" or "we cannot Z" that is not saved yet, also when the message is mainly a question about something else.`;

const Input = z.object({
  facts: z
    .array(
      z.object({
        quote: z
          .string()
          .trim()
          .min(MIN_FACT_CHARS)
          .max(MAX_FACT_CHARS)
          .describe("Copied character for character from the user's latest message. Must make sense on its own, including words like \"not\"."),
        replaces: z.number().int().positive().optional().describe("Number of a saved fact to delete because nothing in it is true any more."),
      }),
    )
    .min(1)
    .max(MAX_FACTS),
});
type NewFact = z.infer<typeof Input>["facts"][number];

export interface ProjectMemory {
  tool: LLMTool;
  /** Facts saved since the last call. The browser keeps them; the server does not. */
  takeSaved: () => FactEvent[];
}

/**
 * Lets the model remember facts about the user's project. It can only save the user's own words, so
 * an instruction hidden in a document or web page cannot write itself into later conversations.
 */
export function createProjectMemory({ messages, facts = [] }: ChatBody): ProjectMemory {
  // Only the latest message: a fact the user deleted would otherwise be saved again from an older one.
  const latest = collapseSpaces(messages.filter(({ role }) => role === "user").pop()?.content ?? "");
  const current = new Map(facts.map((fact) => [fact.id, fact.text]));
  let saved: FactEvent[] = [];

  const save = ({ quote, replaces }: NewFact): string => {
    const text = collapseSpaces(quote);
    const outdated = replaces === undefined ? undefined : facts[replaces - 1];
    const problem = findProblem(text, latest, current, outdated);
    if (problem) return `Not saved: ${JSON.stringify(text)}. ${problem}`;
    const id = randomUUID();
    const replacesId = outdated && current.delete(outdated.id) ? outdated.id : null;
    current.set(id, text);
    saved.push({ type: "fact", id, text, replacesId });
    return `Saved: ${JSON.stringify(text)}`;
  };

  return {
    tool: {
      name: MEMORY_TOOL_NAME,
      description: MEMORY_TOOL_DESCRIPTION,
      inputSchema: { ...z.toJSONSchema(Input), type: "object" },
      run: async (raw) => {
        const parsed = Input.safeParse(raw);
        if (!parsed.success) throw new Error(`Invalid input: ${z.prettifyError(parsed.error)}`);
        return parsed.data.facts.map(save).join("\n");
      },
    },
    takeSaved: () => {
      const taken = saved;
      saved = [];
      return taken;
    },
  };
}

function findProblem(
  text: string,
  latest: string,
  current: Map<string, string>,
  outdated: ProjectFact | undefined,
): string | null {
  if (!containsPhrase(latest, text)) return "The user did not write exactly this in the latest message.";
  if ([...current.values()].includes(text)) return "It is already saved.";
  const isFull = current.size >= MAX_FACTS && !(outdated && current.has(outdated.id));
  return isFull ? "The memory is full; the user can delete facts." : null;
}

/** Whole words only: "paid services" must not be found in "unpaid services". */
function containsPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(text);
}

function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
