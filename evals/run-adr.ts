/**
 * ADR eval: asks each question as in the live chat and as an ADR, with the same prompt, tools and search limit.
 * Coverage and red flags are graded by hand until the judge of week 6.
 * Usage: pnpm eval:adr --ids cal-01,pay-01 [--budget 0.15]. Starts no question that could pass the budget (dollars).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createTools } from "@stackverdict/tools";
import { parse } from "yaml";
import { z } from "zod";
import { costOf, writeAdr } from "./adr.js";
import { answerQuestion } from "./answer.js";
import { checkLinks } from "./links.js";
import { formatLinks, formatUsage, summarizeLinks } from "./summary.js";
import { Question, type Answer } from "./types.js";

/** Two searches for each variant, and their tokens. */
const MAX_COST_PER_QUESTION = 0.06;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { ids: { type: "string" }, budget: { type: "string" } } });
const ids = z.string({ error: "--ids is required" }).parse(values.ids).split(",");
const budget = z.coerce.number().positive().default(0.15).parse(values.budget);
const datasetPath = "./dataset.v1.yaml";
const dataset = z.array(Question).parse(parse(await readFile(new URL(datasetPath, import.meta.url), "utf8")));
const llm = createProviderFromEnv();
const tools = createTools({ githubToken: process.env.GITHUB_TOKEN });

async function report(id: string, variant: string, { text, ...answer }: Answer) {
  const links = await checkLinks(text, answer.returnedUrls);
  const cost = costOf(answer.usage);
  const notes = [answer.error ? `ERROR ${answer.error}` : formatUsage(answer.usage), `${(answer.latencyMs / 1000).toFixed(1)}s`];
  console.log(`${id} ${variant.padEnd(4)} ${notes.join(" · ")} · $${cost.toFixed(4)} · ${formatLinks(summarizeLinks(links))}`);
  return { id, variant, answer: text, ...answer, cost, links };
}

const results: Awaited<ReturnType<typeof report>>[] = [];
let spent = 0;
for (const id of ids) {
  const question = dataset.find((q) => q.id === id);
  if (!question) throw new Error(`Unknown question id: ${id}`);
  if (spent + MAX_COST_PER_QUESTION > budget) {
    console.log(`Stopped before ${id}: $${spent.toFixed(4)} spent of $${budget}`);
    break;
  }
  const pair = await Promise.all([
    answerQuestion(llm, question, tools).then((answer) => report(id, "chat", answer)),
    writeAdr(llm, question, tools).then((answer) => report(id, "adr", answer)),
  ]);
  results.push(...pair);
  spent += pair.reduce((sum, { cost }) => sum + cost, 0);
}

const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}_adr`;
await mkdir(new URL("./results/", import.meta.url), { recursive: true });
const out = new URL(`./results/${runId}.json`, import.meta.url);
await writeFile(out, JSON.stringify({ runId, dataset: datasetPath, results }, null, 2));
console.log(`\n$${spent.toFixed(4)} spent → ${out.pathname}`);
