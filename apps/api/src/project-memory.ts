import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { LLMProvider, Usage } from "@stackverdict/llm";
import { MAX_FACT_CHARS, MAX_FACTS, MEMORY_MAX_TOKENS, MIN_FACT_CHARS } from "./constants.js";
import { buildMemoryMessage, MEMORY_PROMPT } from "./prompts.js";
import type { ChatBody, ProjectFact } from "./schemas.js";
import type { FactEvent } from "./types.js";

const Reply = z.object({
  facts: z.array(z.object({ quote: z.string(), replaces: z.number().int().positive().nullish() })),
});
type NewFact = z.infer<typeof Reply>["facts"][number];

export interface Remembered {
  /** For the browser to store; the server keeps nothing. */
  facts: FactEvent[];
  usage: Usage;
}

/**
 * Finds facts about the user's project in their latest message, with a request of its own: as a tool of
 * the answering model it was skipped too often (ADR 0007). Never throws; a failure means no new facts.
 */
export async function findNewFacts(
  llm: LLMProvider,
  { messages, facts = [] }: ChatBody,
  signal: AbortSignal,
): Promise<Remembered> {
  // Only the latest message: a fact the user deleted would otherwise be saved again from an older one.
  const latest = messages.filter(({ role }) => role === "user").pop()?.content ?? "";
  const input = { system: MEMORY_PROMPT, messages: [{ role: "user" as const, content: buildMemoryMessage(latest, facts) }] };
  let reply = "";
  let usage: Usage = { inputTokens: 0, outputTokens: 0, webSearches: 0 };
  for await (const event of llm.streamChat({ ...input, maxTokens: MEMORY_MAX_TOKENS, signal })) {
    if (event.type === "text") reply += event.delta;
    if (event.type === "done") usage = event.usage;
    // The message can hold what the user wrote, so it is not logged.
    if (event.type === "error" && !signal.aborted) console.error("Finding project facts failed");
  }
  return { facts: acceptFacts(parseReply(reply), latest, facts), usage };
}

function parseReply(reply: string): NewFact[] {
  try {
    // Models like to wrap JSON in a code fence.
    return Reply.parse(JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1))).facts;
  } catch {
    return [];
  }
}

/** Keeps only the user's own words, so a wrong or manipulated reply cannot invent a fact. */
export function acceptFacts(found: NewFact[], message: string, saved: ProjectFact[]): FactEvent[] {
  const latest = collapseSpaces(message);
  const current = new Map(saved.map(({ id, text }) => [id, text]));
  return found.flatMap(({ quote, replaces }) => {
    const text = collapseSpaces(quote);
    const outdated = replaces ? saved[replaces - 1] : undefined;
    const replacesId = outdated && current.has(outdated.id) ? outdated.id : null;
    const isFull = current.size >= MAX_FACTS && !replacesId;
    const isKnown = [...current.values()].includes(text);
    if (isFull || isKnown || !hasValidLength(text) || !containsPhrase(latest, text)) return [];
    const id = randomUUID();
    if (replacesId) current.delete(replacesId);
    current.set(id, text);
    return [{ type: "fact" as const, id, text, replacesId }];
  });
}

function hasValidLength({ length }: string): boolean {
  return length >= MIN_FACT_CHARS && length <= MAX_FACT_CHARS;
}

/** Whole words only: "paid services" must not be found in "unpaid services". */
function containsPhrase(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(text);
}

function collapseSpaces(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
