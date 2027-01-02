import type { Usage } from "@stackverdict/llm";
import type { LinkCheck, SourceCheck, SourceVerdict } from "./types.js";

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

export function countVerdicts(checks: SourceCheck[]): Record<SourceVerdict, number> {
  const counts: Record<SourceVerdict, number> = { supports: 0, partly: 0, contradicts: 0, silent: 0, unreadable: 0 };
  for (const { verdict } of checks) counts[verdict]++;
  return counts;
}

export function formatVerdicts(counts: Record<SourceVerdict, number>): string {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return `${total} linked claims: ${Object.entries(counts).map(([verdict, count]) => `${count} ${verdict}`).join(", ")}`;
}
