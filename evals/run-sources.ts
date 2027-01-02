/**
 * Opens the pages that saved answers link to and checks whether they back the sentence next to the link.
 * Usage: pnpm eval:sources baselines/a.json [--ids edit-01,fw-02] [--budget 0.05]. Paths are relative to evals/.
 * Pages are kept in results/pages, so a second run judges the same text. Delete that folder to read them again.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createTools } from "@stackverdict/tools";
import { z } from "zod";
import { costOf } from "./adr.js";
import { findClaims } from "./claims.js";
import { createPageReader } from "./pages.js";
import { checkPage } from "./source-check.js";
import { countVerdicts, formatVerdicts } from "./summary.js";
import type { Claim, SourceCheck } from "./types.js";

const PARALLEL = 6;
/** Three times what a page costs on average. */
const MAX_COST_PER_PAGE = 0.001;
const PAGES = new URL("./results/pages/", import.meta.url);

const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { budget: { type: "string" }, ids: { type: "string" } },
  allowPositionals: true,
});
const budget = z.coerce.number().positive().default(0.05).parse(values.budget);
const ids = values.ids?.split(",");
const Run = z.object({ results: z.array(z.object({ id: z.string(), variant: z.string(), answer: z.string() })) });
const llm = createProviderFromEnv();
const readPage = createPageReader(createTools({ githubToken: process.env.GITHUB_TOKEN }));
await mkdir(PAGES, { recursive: true });

interface Result { file: string; id: string; variant: string; checks: SourceCheck[]; errors: string[] }
interface Job { result: Result; url: string; claims: Claim[] }

const results: Result[] = [];
const queue: Job[] = [];
for (const file of positionals) {
  for (const { id, variant, answer } of Run.parse(JSON.parse(await readFile(file, "utf8"))).results) {
    if (ids && !ids.includes(id)) continue;
    const result: Result = { file: basename(file), id, variant, checks: [], errors: [] };
    results.push(result);
    const claims = findClaims(answer);
    const urls = [...new Set(claims.map(({ url }) => url))];
    queue.push(...urls.map((url) => ({ result, url, claims: claims.filter((claim) => claim.url === url) })));
  }
}

const reading = new Map<string, Promise<string>>();
function readOnce(url: string): Promise<string> {
  const known = reading.get(url) ?? readSaved(url);
  reading.set(url, known);
  return known;
}
async function readSaved(url: string): Promise<string> {
  const file = new URL(`${createHash("sha256").update(url).digest("hex").slice(0, 16)}.txt`, PAGES);
  const saved = await readFile(file, "utf8").catch(() => null);
  if (saved !== null) return saved;
  const page = (await readPage(url)) ?? "";
  await writeFile(file, page);
  return page;
}

let spent = 0;
async function work(): Promise<void> {
  while (queue.length && spent + PARALLEL * MAX_COST_PER_PAGE <= budget) {
    const job = queue.shift();
    if (!job) return;
    const { result, url, claims } = job;
    const page = await readOnce(url);
    if (!page) {
      result.checks.push(...claims.map((claim): SourceCheck => ({ ...claim, verdict: "unreadable", quote: "", problem: "", unproven: false })));
      continue;
    }
    const { checks, usage, error } = await checkPage(llm, url, page, claims);
    spent += costOf(usage);
    result.checks.push(...checks);
    if (error) result.errors.push(`${url}: ${error}`);
  }
}
await Promise.all(Array.from({ length: PARALLEL }, work));

for (const { id, variant, checks, errors } of results) {
  console.log(`${id.padEnd(9)} ${variant.padEnd(5)} ${formatVerdicts(countVerdicts(checks))}${errors.length ? ` · ${errors.length} errors` : ""}`);
}
const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}_sources`;
const out = new URL(`./results/${runId}.json`, import.meta.url);
await writeFile(out, JSON.stringify({ runId, judge: process.env.LLM_MODEL ?? null, results }, null, 2));
console.log(`\nTotal: ${formatVerdicts(countVerdicts(results.flatMap((r) => r.checks)))}`);
console.log(`${queue.length} pages left · $${spent.toFixed(4)} → ${out.pathname}`);
