/**
 * Asks all questions like the live chat does, but without web search, grades the answers and writes scores.json.
 * Usage: pnpm eval:score [--add] [--sources] [--budget 0.1]. Costs about $0.08.
 * --add keeps the earlier runs of the same prompts and model, so that the score is an average.
 * scores.json is only written when every question was answered and graded.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createDb, saveEvalResults, type NewEvalResult } from "@stackverdict/db";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createTools } from "@stackverdict/tools";
import { parse } from "yaml";
import { z } from "zod";
import { costOf } from "./adr.js";
import { answerQuestion } from "./answer.js";
import { judgeAnswer } from "./judge.js";
import { createPageReader } from "./pages.js";
import { saveLookups, savePages } from "./saved.js";
import { findProblems, fingerprint, percent, Scores, summarize, type Run } from "./score.js";
import { checkAnswer } from "./source-check.js";
import { countVerdicts, formatVerdicts } from "./summary.js";
import { Question, type SourceCheck } from "./types.js";

const PARALLEL = 4;
/** An answer with many lookups, its grade and its links. */
const MAX_COST_PER_QUESTION = 0.008;

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { add: { type: "boolean" }, budget: { type: "string" }, sources: { type: "boolean" } },
});
const { add, budget, sources } = z
  .object({ add: z.boolean().default(false), budget: z.coerce.number().positive().default(0.1), sources: z.boolean().default(false) })
  .parse(values);

const dataset = z.array(Question).parse(parse(await readFile(new URL("./dataset.v1.yaml", import.meta.url), "utf8")));
const llm = createProviderFromEnv();
const model = process.env.LLM_MODEL || "default";
const lookups = await saveLookups(new URL("./results/lookups/", import.meta.url));
const tools = createTools({ githubToken: process.env.GITHUB_TOKEN, fetch: lookups.fetch });
const readPage = await savePages(createPageReader(tools), new URL("./results/pages/", import.meta.url));

let spent = 0;
const checks: SourceCheck[] = [];
const rows: NewEvalResult[] = [];
const problems: string[] = [];

async function measure(question: Question, run: Run): Promise<void> {
  const { text, usage, latencyMs, stopReason, error, toolCalls } = await answerQuestion(llm, question, tools, undefined, { webSearch: false });
  let cost = costOf(usage);
  const verdict = await judgeAnswer(llm, question, text);
  cost += costOf(verdict.usage);
  const problem = error ?? (stopReason === "max_tokens" ? "the answer was cut off" : verdict.error);
  if (problem) problems.push(`${question.id}: ${problem}`);
  if (sources && !problem) {
    const result = await checkAnswer(llm, readPage, text);
    checks.push(...result.checks);
    cost += result.usages.reduce((sum, u) => sum + costOf(u), 0);
  }
  const covered = verdict.points.map(({ yes }) => yes);
  const redFlags = verdict.redFlags.filter(({ yes }) => yes).length;
  run.questions[question.id] = { covered, redFlags };
  run.failedLookups += toolCalls.filter((call) => !call.endsWith(":done")).length;
  run.cost += cost;
  spent += cost;
  rows.push({
    runId: run.runId, questionId: question.id, variant: "chat-no-web", answer: text, redFlagHit: redFlags, latencyMs,
    coverageScore: covered.filter(Boolean).length / Math.max(covered.length, 1), inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
  });
  console.log(`${question.id.padEnd(9)} ${problem ? `ERROR ${problem}` : `${covered.filter(Boolean).length} / ${covered.length} · ${redFlags} red flags`} · $${cost.toFixed(4)}`);
}

const SCORES = new URL("./scores.json", import.meta.url);
const earlier = add ? Scores.parse(JSON.parse(await readFile(SCORES, "utf8"))) : null;
if (earlier && (earlier.fingerprint !== fingerprint(dataset) || earlier.model !== model)) {
  throw new Error("The prompts, questions or model changed after the earlier runs. Measure again without --add.");
}

const run: Run = { runId: `${new Date().toISOString().replace(/[:.]/g, "-")}_score`, cost: 0, failedLookups: 0, questions: {} };
const queue = [...dataset];
async function work(): Promise<void> {
  while (queue.length && spent + PARALLEL * MAX_COST_PER_QUESTION <= budget) {
    const question = queue.shift();
    if (question) await measure(question, run);
  }
}
await Promise.all(Array.from({ length: PARALLEL }, work));
if (lookups.refusedCount()) {
  problems.push(`${lookups.refusedCount()} lookups hit a rate limit. Set GITHUB_TOKEN in .env, or wait an hour: finished lookups are kept for a day.`);
}
if (queue.length) problems.push(`${queue.length} questions left when the budget ran out`);
const { coverage, redFlags } = summarize([run]);
console.log(`\n${percent(coverage)} covered · ${redFlags} red flags · ${run.failedLookups} failed lookups · $${spent.toFixed(4)}`);
// Dataset order, so that a new measurement gives a small diff.
run.questions = Object.fromEntries(dataset.flatMap(({ id }) => (run.questions[id] ? [[id, run.questions[id]]] : [])));

const counts = countVerdicts(checks);
const scores: Scores = {
  model,
  judge: model,
  fingerprint: fingerprint(dataset),
  runs: [...(earlier?.runs ?? []), run],
  sources: checks.length ? { claims: checks.length, warnings: counts.partly + counts.contradicts + counts.silent, unreadable: counts.unreadable } : (earlier?.sources ?? null),
};
const json = `${JSON.stringify(scores, null, 2).replace(/\[[\s,a-z]*\]/g, (list) => list.replace(/\s+/g, " "))}\n`;
await mkdir(new URL("./results/", import.meta.url), { recursive: true });
await writeFile(new URL(`./results/${run.runId}.json`, import.meta.url), JSON.stringify({ scores, rows, checks, problems }, null, 2));
if (checks.length) console.log(formatVerdicts(counts));

if (problems.length) {
  console.error(`scores.json was not written:\n${problems.join("\n")}`);
  process.exitCode = 1;
} else {
  await writeFile(SCORES, json);
  console.log("scores.json written");
  for (const problem of findProblems(scores, dataset)) console.warn(`⚠ CI will fail: ${problem}`);
}

if (process.env.DATABASE_URL && process.env.LLM_PROVIDER !== "mock") {
  const db = createDb();
  await saveEvalResults(db, rows).then(
    () => console.log(`${rows.length} answers saved in eval_results`),
    // The error can hold whole answers; the message alone says enough.
    () => console.warn("The answers were not saved: the database did not accept them. Is it running and migrated?"),
  );
  await db.$client.end();
}
