/**
 * Saving eval: looks for project facts in each message of the memory dataset several times, without
 * answering. Usage: pnpm eval:saving [times], 10 by default.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createProviderFromEnv } from "@stackverdict/llm";
import { parse } from "yaml";
import { z } from "zod";
import { repeatSaving, Scenario } from "./memory.js";
import { formatUsage } from "./summary.js";

const times = z.coerce.number().int().positive().max(50).default(10).parse(process.argv.slice(2).find((arg) => arg !== "--"));
const scenarios = z.array(Scenario).parse(parse(await readFile(new URL("./dataset.memory.v0.yaml", import.meta.url), "utf8")));
const llm = createProviderFromEnv();
const results = await Promise.all(scenarios.flatMap((s) => s.say.map((message) => repeatSaving(llm, s, message, times))));

for (const { id, right, tries, usage } of results) {
  console.log(`${id} ${right} / ${times} right · ${formatUsage(usage)}`);
  const variants = new Map<string, number>();
  for (const facts of tries) variants.set(JSON.stringify(facts), (variants.get(JSON.stringify(facts)) ?? 0) + 1);
  for (const [facts, count] of variants) console.log(`  ${count}× ${facts}`);
}

const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}_saving`;
await mkdir(new URL("./results/", import.meta.url), { recursive: true });
const out = new URL(`./results/${runId}.json`, import.meta.url);
await writeFile(out, JSON.stringify({ runId, times, results }, null, 2));
console.log(`\nRight: ${results.reduce((sum, { right }) => sum + right, 0)} / ${results.length * times} → ${out.pathname}`);
