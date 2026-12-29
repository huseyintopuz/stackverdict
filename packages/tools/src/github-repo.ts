import { z } from "zod";
import { GITHUB_API_URL, GITHUB_TOOL_NAME } from "./constants.js";
import { defineTool } from "./define-tool.js";
import { HttpError, optional } from "./http.js";
import type { GetJson, Tool } from "./types.js";

const Input = z.object({
  owner: z.string().max(39).regex(/^[a-z0-9-]+$/i).describe('Repository owner, e.g. "pmndrs"'),
  repo: z
    .string()
    .max(100)
    .regex(/^(?!\.{1,2}$)[a-z0-9._-]+$/i)
    .describe('Repository name, e.g. "zustand"'),
});

const Repo = z.object({
  html_url: z.string(),
  full_name: z.string(),
  stargazers_count: z.number(),
  open_issues_count: z.number(),
  archived: z.boolean(),
  pushed_at: z.string().nullable(),
  license: z.object({ spdx_id: z.string().nullable() }).nullable().optional(),
});
const Release = z.object({ tag_name: z.string(), published_at: z.string().nullable(), html_url: z.string() });

async function fetchRepo(getJson: GetJson, path: string, signal: AbortSignal): Promise<z.infer<typeof Repo>> {
  try {
    return Repo.parse(await getJson(`${GITHUB_API_URL}/repos/${path}`, signal));
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) throw new Error(`GitHub has no public repository "${path}"`);
    if (err instanceof HttpError && [403, 429].includes(err.status)) throw new Error("GitHub rate limit reached");
    throw err;
  }
}

export function createGithubTool(getJson: GetJson): Tool {
  return defineTool({
    name: GITHUB_TOOL_NAME,
    description:
      "Current facts about one public GitHub repository: stars, license, last push, latest release, whether it is archived. Use it to judge how actively a project is maintained.",
    input: Input,
    run: async ({ owner, repo }, signal) => {
      const path = `${owner}/${repo}`;
      const [facts, release] = await Promise.all([
        fetchRepo(getJson, path, signal),
        // Many repositories publish no releases; that is a 404, not a failure.
        optional(getJson(`${GITHUB_API_URL}/repos/${path}/releases/latest`, signal).then((json) => Release.parse(json))),
      ]);
      return {
        source: facts.html_url,
        repository: facts.full_name,
        stars: facts.stargazers_count,
        openIssuesAndPullRequests: facts.open_issues_count,
        archived: facts.archived,
        lastPushAt: facts.pushed_at,
        license: facts.license?.spdx_id ?? null,
        latestRelease: release && { tag: release.tag_name, publishedAt: release.published_at, source: release.html_url },
      };
    },
  });
}
