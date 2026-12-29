import type { Usage } from "@stackverdict/llm";
import type { LinkCheck } from "./types.js";

export interface LinkSummary {
  total: number;
  live: number;
  dead: number;
  unknown: number;
  /** Links a tool or search returned; null when the run did not record them. */
  returned: number | null;
}

export function summarizeLinks(links: LinkCheck[]): LinkSummary {
  const count = (status: LinkCheck["status"]): number => links.filter((l) => l.status === status).length;
  const recorded = links.filter((l) => l.returned !== null);
  return {
    total: links.length,
    live: count("live"),
    dead: count("dead"),
    unknown: count("unknown"),
    returned: recorded.length ? recorded.filter((l) => l.returned).length : null,
  };
}

export function formatLinks({ total, live, dead, unknown, returned }: LinkSummary): string {
  const origin = returned === null ? "" : `, ${returned} returned by a tool or search`;
  return `${total} links: ${live} live, ${dead} dead, ${unknown} unknown${origin}`;
}

export function formatUsage({ inputTokens, outputTokens, webSearches }: Usage): string {
  return `${inputTokens}→${outputTokens} tok, ${webSearches} searches`;
}
