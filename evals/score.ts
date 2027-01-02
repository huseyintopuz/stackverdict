import { createHash } from "node:crypto";
import { createTools } from "@stackverdict/tools";
import { z } from "zod";
import { buildSystemPrompt } from "../apps/api/src/prompts.js";
import { EVAL_INSTRUCTION, JUDGE_PROMPT } from "./prompts.js";
import type { Question } from "./types.js";

/** Lowest share of points the answers may cover, and most red flags per run. See baselines/README.md for how they were set. */
export const LIMITS = { minCoverage: 0.74, maxRedFlags: 0 };

const Grade = z.object({ covered: z.array(z.boolean()), redFlags: z.number().int().nonnegative() });
const Run = z.object({ runId: z.string(), cost: z.number(), failedLookups: z.number(), questions: z.record(z.string(), Grade) });
export type Run = z.infer<typeof Run>;

/** What `pnpm eval:score` commits and CI checks. */
export const Scores = z.object({
  model: z.string(),
  judge: z.string(),
  fingerprint: z.string(),
  runs: z.array(Run).min(1),
  /** How many linked claims got a warning. For information: too many are false alarms to fail a build. */
  sources: z.object({ claims: z.number(), warnings: z.number(), unreadable: z.number() }).nullable(),
});
export type Scores = z.infer<typeof Scores>;

export interface Summary {
  coverage: number;
  redFlags: number;
}

/** Changes when the questions, the chat prompt, the lookup tools or the judge's prompt change, so old scores stop counting. */
export function fingerprint(dataset: Question[]): string {
  const tools = createTools().map(({ name, description, inputSchema }) => ({ name, description, inputSchema }));
  // A fixed date: the prompt contains today's, which is not a change.
  const parts = [buildSystemPrompt(new Date(0)), EVAL_INSTRUCTION, JUDGE_PROMPT, tools, dataset];
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 16);
}

/** Averages over the runs. */
export function summarize(runs: Run[]): Summary {
  const grades = runs.flatMap(({ questions }) => Object.values(questions));
  const points = grades.flatMap(({ covered }) => covered);
  return {
    coverage: points.filter(Boolean).length / Math.max(points.length, 1),
    redFlags: grades.reduce((sum, { redFlags }) => sum + redFlags, 0) / Math.max(runs.length, 1),
  };
}

/** Everything that should fail the check, in words that say what to do. */
export function findProblems(scores: Scores, dataset: Question[], limits = LIMITS): string[] {
  const { coverage, redFlags } = summarize(scores.runs);
  const isComplete = scores.runs.every(
    ({ questions }) =>
      Object.keys(questions).length === dataset.length &&
      dataset.every(({ id, must_cover }) => questions[id]?.covered.length === must_cover.length),
  );
  return [
    ...(scores.fingerprint === fingerprint(dataset)
      ? []
      : ["The prompt, tools, judge or questions changed after the last measurement. Run `pnpm eval:score` and commit evals/scores.json."]),
    ...(isComplete ? [] : ["scores.json does not have a grade for every point of every question."]),
    ...(coverage >= limits.minCoverage ? [] : [`The answers cover ${percent(coverage)} of the points; at least ${percent(limits.minCoverage)} is needed.`]),
    ...(redFlags <= limits.maxRedFlags ? [] : [`The answers assert ${redFlags} red flags per run; at most ${limits.maxRedFlags} is allowed.`]),
  ];
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`;
}
