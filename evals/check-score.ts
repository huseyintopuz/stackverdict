/** Checks the committed scores. No model calls and no keys, so CI runs it for free. Usage: pnpm eval:check */
import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { z } from "zod";
import { findProblems, LIMITS, percent, Scores, summarize } from "./score.js";
import { Question } from "./types.js";

const read = (path: string): Promise<string> => readFile(new URL(path, import.meta.url), "utf8");
const dataset = z.array(Question).parse(parse(await read("./dataset.v1.yaml")));
const scores = Scores.parse(JSON.parse(await read("./scores.json")));

const { coverage, redFlags } = summarize(scores.runs);
console.log(`${scores.model}: ${percent(coverage)} of the points covered (at least ${percent(LIMITS.minCoverage)}), ${redFlags} red flags (at most ${LIMITS.maxRedFlags})`);
const problems = findProblems(scores, dataset);
for (const problem of problems) console.error(`✗ ${problem}`);
if (problems.length) process.exitCode = 1;
else console.log("✓ The quality check passes.");
