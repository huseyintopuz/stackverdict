import type { Tool } from "@stackverdict/tools";
import { z } from "zod";
import type { Accepted, Expected } from "./types.js";

const LOOKUP_TIMEOUT_MS = 15_000;

const NpmFacts = z.object({ latestVersion: z.string() });
const GithubFacts = z.object({ latestRelease: z.object({ tag: z.string() }) });

/** Accepted answers for a fresh fact; npm and GitHub values are read now. */
export async function resolveExpected(expected: Expected, tools: Tool[]): Promise<Accepted> {
  if ("any_of" in expected) return { values: expected.any_of, needsAll: false };
  if ("all_of" in expected) return { values: expected.all_of, needsAll: true };
  return { values: [await readLatestVersion(expected, tools)], needsAll: false };
}

async function readLatestVersion(expected: { npm: string } | { github: string }, tools: Tool[]): Promise<string> {
  if ("npm" in expected) {
    return NpmFacts.parse(await lookup(tools, "npm_package", { name: expected.npm })).latestVersion;
  }
  const [owner, repo] = expected.github.split("/");
  const { latestRelease } = GithubFacts.parse(await lookup(tools, "github_repo", { owner, repo }));
  return latestRelease.tag.replace(/^v/, "");
}

async function lookup(tools: Tool[], name: string, input: unknown): Promise<unknown> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`No tool named ${name}`);
  return JSON.parse(await runWithRetry(tool, input));
}

/** Retries once: npm and GitHub fail now and then, and nothing has been paid for yet. */
async function runWithRetry(tool: Tool, input: unknown): Promise<string> {
  const attempt = (): Promise<string> => tool.run(input, AbortSignal.timeout(LOOKUP_TIMEOUT_MS));
  return attempt().catch(attempt);
}

/** True when the answer contains the accepted values as a whole: 5.1.1 does not match 15.1.1 or 5.1.10. */
export function matchesExpected(text: string, { values, needsAll }: Accepted): boolean {
  const isInText = (value: string): boolean => {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\d.])${escaped}(?![\\d-]|\\.\\d)`, "i").test(text);
  };
  return needsAll ? values.every(isInText) : values.some(isInText);
}
