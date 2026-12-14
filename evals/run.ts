/**
 * Eval runner — v0.
 * Week 1: asks every question, records answer + tokens + latency, and does a naive
 * red-flag check. Week 6 replaces the naive check with an LLM judge + citation checks.
 *
 * Usage: pnpm eval [--limit 5] [--ids mob-03,pay-01] [--variant baseline]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parse } from "yaml";
import { z } from "zod";
import { createProviderFromEnv } from "@stackverdict/llm";

const Question = z.object({
  id: z.string(),
  category: z.string(),
  question: z.string(),
  context: z.record(z.string(), z.unknown()).optional(),
  must_cover: z.array(z.string()),
  must_cite: z.array(z.string()),
  red_flags: z.array(z.string()),
  verified: z.boolean(),
});
type Question = z.infer<typeof Question>;

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const limit = Number(flag("limit") ?? Infinity);
const variant = flag("variant") ?? "baseline";
const ids = flag("ids")?.split(",").map((s) => s.trim()).filter(Boolean);

const dataset = z.array(Question).parse(parse(await readFile(new URL("./dataset.v0.yaml", import.meta.url), "utf8")));
const llm = createProviderFromEnv();
const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}_${variant}`;

function prompt(q: Question) {
  const ctx = q.context ? `\n\nContext:\n${JSON.stringify(q.context, null, 2)}` : "";
  return `${q.question}${ctx}\n\nGive a recommendation with trade-offs. Cite sources by URL where you can.`;
}

const results = [];
const selected = ids ? dataset.filter((q) => ids.includes(q.id)) : dataset;
if (ids) {
  const missing = ids.filter((id) => !dataset.some((q) => q.id === id));
  if (missing.length) throw new Error(`Unknown question id(s): ${missing.join(", ")}`);
}

for (const q of selected.slice(0, limit)) {
  let answer = "";
  let usage = { inputTokens: 0, outputTokens: 0 };
  let latencyMs = 0;
  let stopReason: string | null = null;
  let error: string | undefined;

  for await (const ev of llm.streamChat({ messages: [{ role: "user", content: prompt(q) }], maxTokens: 8192 })) {
    if (ev.type === "text") answer += ev.delta;
    if (ev.type === "done") ({ usage, latencyMs, stopReason } = ev);
    if (ev.type === "error") error = ev.message;
  }

  const truncated = stopReason === "max_tokens";
  results.push({ id: q.id, category: q.category, variant, answer, usage, latencyMs, stopReason, truncated, error });
  console.log(`${q.id.padEnd(10)} ${error ? "ERROR " + error : `${usage.outputTokens} tok  ${(latencyMs / 1000).toFixed(1)}s${truncated ? "  ⚠ TRUNCATED" : ""}`}`);
}

await mkdir(new URL("./results/", import.meta.url), { recursive: true });
const out = new URL(`./results/${runId}.json`, import.meta.url);
await writeFile(out, JSON.stringify({ runId, variant, results }, null, 2));

const tokens = results.reduce((s, r) => s + r.usage.inputTokens + r.usage.outputTokens, 0);
const avgLatency = results.reduce((s, r) => s + r.latencyMs, 0) / Math.max(results.length, 1);
const truncatedCount = results.filter((r) => r.truncated).length;
console.log(`\n${results.length} questions · ${tokens} tokens · avg ${(avgLatency / 1000).toFixed(1)}s → ${out.pathname}`);
if (truncatedCount) console.log(`⚠ ${truncatedCount} answer(s) hit max_tokens — scores for these are not valid.`);
console.log("Grading (coverage, red flags, citations) arrives in week 6.");
