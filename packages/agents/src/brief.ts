import { z } from "zod";
import type { ChatMessage } from "@stackverdict/llm";
import { MAX_CONSTRAINTS, MAX_OPTIONS, MAX_RESEARCH_ITEMS, MAX_TITLE_CHARS } from "./constants.js";
import type { Brief } from "./types.js";

const Text = z.string().transform(toOneLine).pipe(z.string().min(1));

/** Models add items or leave a list out; neither is worth failing the run. */
function list(max: number): z.ZodType<string[]> {
  return z.array(Text).transform((items) => items.slice(0, max)).catch([]);
}

const BriefReply = z.object({
  title: Text,
  question: Text,
  options: list(MAX_OPTIONS),
  constraints: list(MAX_CONSTRAINTS),
  research: list(MAX_RESEARCH_ITEMS),
});

/** Falls back to the user's own words and saved facts, so a badly formatted plan does not end the run. */
export function parseBrief(reply: string, messages: ChatMessage[], facts: string[]): Brief {
  try {
    // Models like to wrap JSON in a code fence.
    const { title, ...rest } = BriefReply.parse(JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1)));
    return { ...rest, title: shorten(title) };
  } catch {
    const question = messages.filter(({ role }) => role === "user").pop()?.content.trim() ?? "";
    return { title: shorten(toOneLine(question)), question, options: [], constraints: facts, research: [] };
  }
}

function toOneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function shorten(text: string): string {
  return text.length > MAX_TITLE_CHARS ? `${text.slice(0, MAX_TITLE_CHARS - 1).trimEnd()}…` : text;
}
