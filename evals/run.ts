/**
 * Eval runner. Asks every question, then checks what can be checked without a judge:
 * links that open, links that really came from a tool, and fresh facts with a known answer.
 * Week 6 adds an LLM judge for coverage and red flags.
 *
 * Usage: pnpm eval [--limit 5] [--ids mob-03,pay-01] [--dataset v1|v0|fresh|documents] [--tools] [--documents] [--variant name]
 * `LLM_PROVIDER=mock pnpm eval ...` tests the runner without API spend.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createTools } from "@stackverdict/tools";
import { parse } from "yaml";
import { z } from "zod";
import { answerQuestion } from "./answer.js";
import { parseEvalArgs } from "./args.js";
import { openDocumentSearch, type DocumentSearch } from "./document-search.js";
import { matchesExpected, resolveExpected } from "./expected.js";
import { checkLinks } from "./links.js";
import { formatLinks, formatUsage, summarizeLinks } from "./summary.js";
import { Question, type Accepted } from "./types.js";

const { limit, ids, datasetPath, useTools, useDocuments, variant } = parseEvalArgs(process.argv.slice(2));
const dataset = z.array(Question).parse(parse(await readFile(new URL(datasetPath, import.meta.url), "utf8")));
const missing = ids?.filter((id) => !dataset.some((q) => q.id === id)) ?? [];
if (missing.length) throw new Error(`Unknown question id(s): ${missing.join(", ")}`);

const llm = createProviderFromEnv();
const tools = createTools({ githubToken: process.env.GITHUB_TOKEN });
const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}_${variant}`;

const selected = dataset.filter(({ id }) => !ids || ids.includes(id)).slice(0, limit);
// Before any model call: a failed lookup must stop the run while it is still free.
const acceptedById = new Map<string, Accepted>();
for (const { id, expected } of selected) if (expected) acceptedById.set(id, await resolveExpected(expected, tools));

const searches = new Map<string, DocumentSearch>();
for (const { document } of useDocuments ? selected : []) {
  if (document && !searches.has(document)) searches.set(document, await openDocumentSearch(document, process.env));
}

const results = [];
for (const q of selected) {
  const search = searches.get(q.document ?? "");
  await search?.waitForCapacity();
  const { text, ...answer } = await answerQuestion(llm, q, useTools ? tools : undefined, search?.tool);
  const links = await checkLinks(text, useTools ? answer.returnedUrls : undefined);
  const accepted = acceptedById.get(q.id) ?? null;
  const correct = accepted && matchesExpected(text, accepted);
  const rightPages = search && q.expected_pages ? q.expected_pages.every((page) => answer.citedPages.includes(page)) : null;
  const truncated = answer.stopReason === "max_tokens";
  results.push({ id: q.id, category: q.category, variant, answer: text, ...answer, truncated, links, accepted, correct, rightPages });

  const notes = [
    answer.error ? `ERROR ${answer.error}` : formatUsage(answer.usage),
    `${(answer.latencyMs / 1000).toFixed(1)}s`,
    formatLinks(summarizeLinks(links)),
    ...(correct === null ? [] : [correct ? "CORRECT" : `WRONG (expected ${accepted?.values.join(" / ")})`]),
    ...(rightPages === null ? [] : [`pages ${answer.citedPages.join(", ") || "none"} ${rightPages ? "RIGHT" : "WRONG"}`]),
    ...(truncated ? ["⚠ TRUNCATED"] : []),
  ];
  console.log(`${q.id.padEnd(10)} ${notes.join(" · ")}`);
}
for (const search of searches.values()) await search.close();

await mkdir(new URL("./results/", import.meta.url), { recursive: true });
const out = new URL(`./results/${runId}.json`, import.meta.url);
await writeFile(out, JSON.stringify({ runId, variant, dataset: datasetPath, results }, null, 2));

const facts = results.filter((r) => r.correct !== null);
const webSearches = results.reduce((sum, r) => sum + r.usage.webSearches, 0);
console.log(`\n${results.length} questions · ${webSearches} web searches → ${out.pathname}`);
console.log(formatLinks(summarizeLinks(results.flatMap((r) => r.links))));
const cited = results.filter((r) => r.rightPages !== null);
if (facts.length) console.log(`Facts: ${facts.filter((r) => r.correct).length} / ${facts.length} correct`);
if (cited.length) console.log(`Right pages cited: ${cited.filter((r) => r.rightPages).length} / ${cited.length}`);
