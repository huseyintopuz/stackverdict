import type { LLMProvider, Usage } from "@stackverdict/llm";
import { z } from "zod";
import { collectAnswer } from "./answer.js";
import { findClaims, groupByPage } from "./claims.js";
import { excerpt } from "./excerpt.js";
import { buildSourceMessage, SOURCE_PROMPT } from "./prompts.js";
import { isQuoted } from "./quote.js";
import type { Claim, SourceCheck } from "./types.js";

const MAX_TOKENS = 4096;
const MAX_PAGE_CHARS = 9_000;
/** Looked-up facts are short, e.g. "license":"MIT". */
const MIN_QUOTE_CHARS = 8;

const Text = z.string().nullish().transform((text) => text ?? "");
const Reply = z.object({
  checks: z.array(z.object({ quote: Text, verdict: z.enum(["supports", "partly", "contradicts", "silent"]), problem: Text })),
});

export interface PageVerdict {
  checks: SourceCheck[];
  usage: Usage;
  error?: string;
}

/** Checks all claims of one answer that link to the same page. A verdict needs a quote that is on the page. */
export async function checkPage(llm: LLMProvider, url: string, page: string, claims: Claim[]): Promise<PageVerdict> {
  const text = excerpt(page, claims, MAX_PAGE_CHARS);
  const messages = [{ role: "user" as const, content: buildSourceMessage(url, text, claims) }];
  const reply = await collectAnswer(llm.streamChat({ system: SOURCE_PROMPT, messages, maxTokens: MAX_TOKENS }));
  if (reply.error) return { checks: [], usage: reply.usage, error: reply.error };
  const checks = parseChecks(reply.text);
  if (checks?.length !== claims.length) return { checks: [], usage: reply.usage, error: "The judge did not reply with one check per sentence." };
  return { checks: claims.map((claim, i) => decide(claim, checks[i], page)), usage: reply.usage };
}

/** A page that cannot be read says nothing about its claims. */
export function unreadable(claims: Claim[]): SourceCheck[] {
  return claims.map((claim) => ({ ...claim, verdict: "unreadable", quote: "", problem: "", unproven: false }));
}

/** Checks every linked claim of one answer. Pages the judge gave no usable reply for are left out. */
export async function checkAnswer(
  llm: LLMProvider,
  readPage: (url: string) => Promise<string>,
  answer: string,
): Promise<{ checks: SourceCheck[]; usages: Usage[] }> {
  const results = await Promise.all(
    groupByPage(findClaims(answer)).map(async ({ url, claims }) => {
      const page = await readPage(url);
      return page ? checkPage(llm, url, page, claims) : { checks: unreadable(claims), usage: null };
    }),
  );
  return { checks: results.flatMap(({ checks }) => checks), usages: results.flatMap(({ usage }) => (usage ? [usage] : [])) };
}

function decide(claim: Claim, check: z.infer<typeof Reply>["checks"][number] | undefined, page: string): SourceCheck {
  const { verdict = "silent", quote = "", problem = "" } = check ?? {};
  const unproven = verdict !== "silent" && !isQuoted(quote, page, MIN_QUOTE_CHARS);
  return { ...claim, verdict: unproven ? "silent" : verdict, quote, problem, unproven };
}

function parseChecks(text: string): z.infer<typeof Reply>["checks"] | null {
  try {
    return Reply.parse(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1))).checks;
  } catch {
    return null;
  }
}
