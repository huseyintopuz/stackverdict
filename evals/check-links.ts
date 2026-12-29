/**
 * Checks the links in saved eval runs. No model calls, so it is free and works on old runs.
 *
 * Usage: pnpm --filter @stackverdict/evals check:links baselines/*.json
 */
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { checkLinks } from "./links.js";
import { formatLinks, summarizeLinks } from "./summary.js";
import type { LinkCheck } from "./types.js";

const Run = z.object({ results: z.array(z.object({ id: z.string(), answer: z.string() })) });

const all: LinkCheck[] = [];
for (const file of process.argv.slice(2).filter((arg) => arg !== "--")) {
  const { results } = Run.parse(JSON.parse(await readFile(file, "utf8")));
  for (const { id, answer } of results) {
    const links = await checkLinks(answer);
    all.push(...links);
    console.log(`${id.padEnd(10)} ${formatLinks(summarizeLinks(links))}`);
    for (const { url, status } of links) if (status !== "live") console.log(`  ${status.padEnd(8)} ${url}`);
  }
}
console.log(`\nTotal: ${formatLinks(summarizeLinks(all))}`);
