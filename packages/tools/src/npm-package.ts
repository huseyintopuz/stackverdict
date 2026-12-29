import { z } from "zod";
import { NPM_DOWNLOADS_URL, NPM_PACKAGE_PAGE_URL, NPM_REGISTRY_URL, NPM_TOOL_NAME } from "./constants.js";
import { defineTool } from "./define-tool.js";
import { HttpError, optional } from "./http.js";
import type { GetJson, Tool } from "./types.js";

const Input = z.object({
  name: z
    .string()
    .max(214)
    .regex(/^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/i)
    .describe('Exact npm package name, e.g. "zustand" or "@tanstack/react-query"'),
});

const Manifest = z.object({
  version: z.string(),
  license: z.string().optional().catch(undefined),
  deprecated: z.string().optional().catch(undefined),
  repository: z.object({ url: z.string() }).optional().catch(undefined),
  engines: z.record(z.string(), z.string()).optional().catch(undefined),
});
const Downloads = z.object({ downloads: z.number() });
const SearchResult = z.object({
  objects: z.array(z.object({ package: z.object({ name: z.string(), version: z.string(), date: z.string() }) })),
});

/** The full registry document has every publish date but can exceed 30 MB, so the date comes from search. */
async function publishedAt(getJson: GetJson, name: string, version: string, signal: AbortSignal): Promise<string | null> {
  const url = `${NPM_REGISTRY_URL}/-/v1/search?size=5&text=${encodeURIComponent(name)}`;
  const { objects } = SearchResult.parse(await getJson(url, signal));
  return objects.find((o) => o.package.name === name && o.package.version === version)?.package.date ?? null;
}

async function fetchManifest(getJson: GetJson, name: string, signal: AbortSignal): Promise<z.infer<typeof Manifest>> {
  try {
    return Manifest.parse(await getJson(`${NPM_REGISTRY_URL}/${encodeURIComponent(name)}/latest`, signal));
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) throw new Error(`npm has no package named "${name}"`);
    throw err;
  }
}

export function createNpmTool(getJson: GetJson): Tool {
  return defineTool({
    name: NPM_TOOL_NAME,
    description:
      "Current facts about one npm package: latest version and its publish date, license, deprecation, weekly downloads, repository. Use it before stating any of these.",
    input: Input,
    run: async ({ name }, signal) => {
      const [manifest, downloads] = await Promise.all([
        fetchManifest(getJson, name, signal),
        optional(getJson(`${NPM_DOWNLOADS_URL}/${name}`, signal).then((json) => Downloads.parse(json).downloads)),
      ]);
      return {
        source: `${NPM_PACKAGE_PAGE_URL}/${name}`,
        name,
        latestVersion: manifest.version,
        publishedAt: await optional(publishedAt(getJson, name, manifest.version, signal)),
        license: manifest.license ?? null,
        deprecated: manifest.deprecated ?? false,
        weeklyDownloads: downloads,
        repository: manifest.repository?.url ?? null,
        engines: manifest.engines ?? null,
      };
    },
  });
}
