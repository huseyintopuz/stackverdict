/**
 * Memory eval: earlier conversations state facts, a new one has to use them.
 *
 * Usage: pnpm eval:memory [--ids mem-01,mem-04] [--no-memory]
 * `--no-memory` asks only the final questions. `LLM_PROVIDER=mock` tests the runner without API spend.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createTools } from "@stackverdict/tools";
import { parse } from "yaml";
import { z } from "zod";
import { runScenario, Scenario } from "./memory.js";
import { formatUsage } from "./summary.js";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { ids: { type: "string" }, "no-memory": { type: "boolean", default: false } },
});
const ids = values.ids?.split(",");
const useMemory = !values["no-memory"];
const variant = useMemory ? "memory" : "no-memory";
const scenarios = z.array(Scenario).parse(parse(await readFile(new URL("./dataset.memory.v0.yaml", import.meta.url), "utf8")));
// Without memory a scenario without a final question has nothing to ask.
const selected = scenarios.filter(({ id, question }) => (!ids || ids.includes(id)) && (useMemory || question));
if (!selected.length) throw new Error("No scenario selected");

const llm = createProviderFromEnv();
const tools = createTools({ githubToken: process.env.GITHUB_TOKEN });
// Scenarios do not depend on each other; only the turns inside one do.
const results = await Promise.all(selected.map((scenario) => runScenario(llm, scenario, tools, useMemory)));

for (const { id, turns, usedFact, missing, unwanted } of results) {
  console.log(`\n${id}${usedFact === null ? "" : usedFact ? " · USED" : " · NOT USED"}`);
  for (const { message, facts, usage, latencyMs, toolCalls, error } of turns) {
    console.log(`  ${JSON.stringify(message.slice(0, 70))} ${error ? `ERROR ${error}` : formatUsage(usage)} · ${(latencyMs / 1000).toFixed(1)}s · ${toolCalls.join(", ") || "no tools"}`);
    if (facts) console.log(`    remembered: ${JSON.stringify(facts)}`);
  }
  if (missing.length) console.log(`  MISSING ${missing.join(", ")}`);
  if (unwanted.length) console.log(`  UNWANTED ${unwanted.join(", ")}`);
}

const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}_${variant}`;
await mkdir(new URL("./results/", import.meta.url), { recursive: true });
const out = new URL(`./results/${runId}.json`, import.meta.url);
await writeFile(out, JSON.stringify({ runId, variant, results }, null, 2));

const turns = results.flatMap((result) => result.turns);
const sum = (key: "inputTokens" | "outputTokens"): number => turns.reduce((total, { usage }) => total + usage[key], 0);
const asked = results.filter(({ usedFact }) => usedFact !== null);
console.log(`\n${turns.length} answers · ${sum("inputTokens")}→${sum("outputTokens")} tok → ${out.pathname}`);
console.log(`Used the earlier fact: ${asked.filter(({ usedFact }) => usedFact).length} / ${asked.length}`);
if (useMemory) console.log(`Saved exactly what it should: ${results.filter((r) => !r.missing.length && !r.unwanted.length).length} / ${results.length}`);
