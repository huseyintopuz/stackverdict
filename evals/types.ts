import type { Usage } from "@stackverdict/llm";
import { z } from "zod";

/**
 * How a fresh fact is checked. `npm` and `github` read the true value when the eval runs,
 * so those items never go stale; `any_of` lists accepted spellings of a fixed fact, `all_of`
 * values that must all be there.
 */
export const Expected = z.union([
  z.object({ npm: z.string() }).strict(),
  z.object({ github: z.string().regex(/^[^/]+\/[^/]+$/) }).strict(),
  z.object({ any_of: z.array(z.string()).min(1) }).strict(),
  z.object({ all_of: z.array(z.string()).min(1) }).strict(),
]);
export type Expected = z.infer<typeof Expected>;

export const Question = z.object({
  id: z.string(),
  category: z.string(),
  question: z.string(),
  context: z.record(z.string(), z.unknown()).optional(),
  must_cover: z.array(z.string()).default([]),
  must_cite: z.array(z.string()).default([]),
  red_flags: z.array(z.string()).default([]),
  expected: Expected.optional(),
  /** File in documents/ that the question is about. */
  document: z.string().regex(/^[\w-]+\.md$/).optional(),
  /** Pages of it the answer has to cite. */
  expected_pages: z.array(z.number().int().positive()).optional(),
  /** Official pages that confirm the factual points. */
  sources: z.array(z.url({ protocol: /^https$/ })).default([]),
  verified: z.boolean(),
});
export type Question = z.infer<typeof Question>;

/** Values an answer is checked against: one of them is enough, or all are needed. */
export interface Accepted {
  values: string[];
  needsAll: boolean;
}

/** One model answer, before grading. */
export interface Answer {
  text: string;
  usage: Usage;
  latencyMs: number;
  stopReason: string | null;
  error?: string;
  /** Tools that finished, in order, e.g. "npm_package:done". */
  toolCalls: string[];
  /** Document pages the answer cites, in order. */
  citedPages: number[];
  /** URLs our tools returned, plus the search results the answer links or cites. */
  returnedUrls: string[];
}

/** `unknown`: the site blocked the check or failed, so the link is neither proven nor disproven. */
export type LinkStatus = "live" | "dead" | "unknown";

export interface LinkCheck {
  url: string;
  status: LinkStatus;
  /** A tool or search returned this URL during the answer; null when that was not recorded. */
  returned: boolean | null;
}

/** The judge's decision on one point or red flag. */
export interface Decision {
  yes: boolean;
  quote: string;
  /** The judge said yes, but its quote is not in the answer. Counted as no. */
  unproven: boolean;
}

export interface Verdict {
  points: Decision[];
  redFlags: Decision[];
  usage: Usage;
  /** Without a usable reply there is no grade, which is not the same as a low one. */
  error?: string;
}

/** A sentence of an answer and one page it links to. */
export interface Claim {
  url: string;
  /** The sentence, with the place of the link marked. */
  text: string;
  /** What the same paragraph says before it. */
  before: string;
}

/** `unreadable`: the page could not be opened, so nothing is known about the claim. */
export type SourceVerdict = "supports" | "partly" | "contradicts" | "silent" | "unreadable";

export interface SourceCheck extends Claim {
  verdict: SourceVerdict;
  /** The words of the page behind the verdict. */
  quote: string;
  /** What the page does not say, for `partly` and `contradicts`. */
  problem: string;
  /** The judge gave a quote that is not on the page; its verdict was replaced by `silent`. */
  unproven: boolean;
}
