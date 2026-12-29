import { createGithubTool } from "./github-repo.js";
import { createGetJson } from "./http.js";
import { createNpmTool } from "./npm-package.js";
import type { Tool, ToolsConfig } from "./types.js";

export type { Tool, ToolInputSchema, ToolsConfig } from "./types.js";

/** Every read-only lookup tool the model gets. */
export function createTools({ githubToken, fetch: fetchFn = fetch }: ToolsConfig = {}): Tool[] {
  const githubHeaders = {
    Accept: "application/vnd.github+json",
    ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
  };
  return [createNpmTool(createGetJson(fetchFn)), createGithubTool(createGetJson(fetchFn, githubHeaders))];
}
