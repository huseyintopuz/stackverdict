import type { Tool } from "@stackverdict/tools";
import { z } from "zod";
import type { Expected } from "./types.js";

const NpmFacts = z.object({ latestVersion: z.string() });
const GithubFacts = z.object({ latestRelease: z.object({ tag: z.string() }) });

/** Accepted answers for a fresh fact; npm and GitHub values are read now. */
export async function resolveExpected(expected: Expected, tools: Tool[]): Promise<string[]> {
  if ("any_of" in expected) return expected.any_of;
  if ("npm" in expected) {
    return [NpmFacts.parse(await lookup(tools, "npm_package", { name: expected.npm })).latestVersion];
  }
  const [owner, repo] = expected.github.split("/");
  const { latestRelease } = GithubFacts.parse(await lookup(tools, "github_repo", { owner, repo }));
  return [latestRelease.tag.replace(/^v/, "")];
}

async function lookup(tools: Tool[], name: string, input: unknown): Promise<unknown> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`No tool named ${name}`);
  return JSON.parse(await tool.run(input, AbortSignal.timeout(15_000)));
}

/** True when the answer contains one accepted value as a whole: 5.1.1 does not match 15.1.1 or 5.1.10. */
export function matchesExpected(text: string, accepted: string[]): boolean {
  return accepted.some((value) => {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\d.])${escaped}(?![\\d-]|\\.\\d)`, "i").test(text);
  });
}
