/**
 * Grades the answers of saved runs: which points they cover and which red flags they assert.
 * Usage: pnpm eval:judge baselines/a.json baselines/b.json [--budget 0.05]. Paths are relative to evals/.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { createProviderFromEnv } from "@stackverdict/llm";
import { parse } from "yaml";
import { z } from "zod";
import { costOf } from "./adr.js";
import { judgeAnswer } from "./judge.js";
import { Question } from "./types.js";

const PARALLEL = 4;
/** A long answer and its decisions, with room for the model's thinking. */
const MAX_COST_PER_ANSWER = 0.0015;

const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { budget: { type: "string" } },
  allowPositionals: true,
});
const budget = z.coerce.number().positive().default(0.05).parse(values.budget);
const Run = z.object({ results: z.array(z.object({ id: z.string(), variant: z.string(), answer: z.string() })) });
const dataset = z.array(Question).parse(parse(await readFile(new URL("./dataset.v1.yaml", import.meta.url), "utf8")));
const llm = createProviderFromEnv();

const files = await Promise.all(positionals.map(async (file) => ({ file, run: Run.parse(JSON.parse(await readFile(file, "utf8"))) })));
const queue = files.flatMap(({ file, run }) => run.results.map((answer) => ({ file: basename(file), ...answer })));

const results: (Awaited<ReturnType<typeof grade>>)[] = [];
let spent = 0;

async function grade({ file, id, variant, answer }: (typeof queue)[number]) {
  const question = dataset.find((q) => q.id === id);
  if (!question) throw new Error(`Unknown question id: ${id}`);
  const verdict = await judgeAnswer(llm, question, answer);
  const covered = verdict.points.filter(({ yes }) => yes).length;
  return { file, id, variant, covered, total: question.must_cover.length, ...verdict, cost: costOf(verdict.usage) };
}

async function work(): Promise<void> {
  while (queue.length && spent + PARALLEL * MAX_COST_PER_ANSWER <= budget) {
    const next = queue.shift();
    if (!next) return;
    const result = await grade(next);
    spent += result.cost;
    results.push(result);
    const unproven = [...result.points, ...result.redFlags].filter((d) => d.unproven).length;
    const flags = result.redFlags.filter(({ yes }) => yes).length;
    const score = result.error ? `ERROR ${result.error}` : `${result.covered} / ${result.total} · ${flags} red flags · ${unproven} unproven`;
    console.log(`${result.id.padEnd(9)} ${result.variant.padEnd(9)} ${score} · $${result.cost.toFixed(4)}`);
  }
}
await Promise.all(Array.from({ length: PARALLEL }, work));

const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}_judge`;
await mkdir(new URL("./results/", import.meta.url), { recursive: true });
const out = new URL(`./results/${runId}.json`, import.meta.url);
await writeFile(out, JSON.stringify({ runId, dataset: "./dataset.v1.yaml", judge: process.env.LLM_MODEL ?? null, results }, null, 2));
console.log(`\n${results.length} graded, ${queue.length} left · $${spent.toFixed(4)} → ${out.pathname}`);
