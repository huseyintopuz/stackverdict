import type { LinkCheck, LinkStatus } from "./types.js";

const TIMEOUT_MS = 10_000;
const DEAD_STATUSES = [404, 410];

/** Distinct http(s) URLs in an answer, without the punctuation or Markdown around them. */
export function extractUrls(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>()[\]"`|]+/g) ?? [];
  return [...new Set(found.map((url) => url.replace(/[.,;:!?*'_]+$/, "")))];
}

/** Model-written URLs are untrusted: only public host names are requested, never IPs or local names. */
export function isPublicUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const { hostname } = new URL(url);
  return /^([a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i.test(hostname) && !/\.(local|localhost|internal|test)$/i.test(hostname);
}

/** npmjs.com blocks scripts, so a package page is checked through the registry that backs it. */
function toCheckableUrl(url: string): string {
  const name = /^https:\/\/(?:www\.)?npmjs\.com\/package\/((?:@[^/?#]+\/)?[^/?#]+)\/?$/.exec(url)?.[1];
  return name ? `https://registry.npmjs.org/${name.replace("/", "%2f")}/latest` : url;
}

export async function checkUrl(url: string, fetchFn: typeof fetch = fetch): Promise<LinkStatus> {
  if (!isPublicUrl(url)) return "unknown";
  try {
    const res = await fetchFn(toCheckableUrl(url), {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; link-check)", Accept: "text/html,*/*" },
    });
    await res.body?.cancel();
    if (res.ok) return "live";
    return DEAD_STATUSES.includes(res.status) ? "dead" : "unknown";
  } catch (err) {
    const cause = err instanceof Error ? (err.cause as { code?: string } | undefined) : undefined;
    return cause?.code === "ENOTFOUND" ? "dead" : "unknown";
  }
}

/** Checks every link in an answer. Pass `returnedUrls` when the run recorded what tools returned. */
export async function checkLinks(
  text: string,
  returnedUrls?: string[],
  fetchFn: typeof fetch = fetch,
): Promise<LinkCheck[]> {
  return Promise.all(
    extractUrls(text).map(async (url) => ({
      url,
      status: await checkUrl(url, fetchFn),
      returned: returnedUrls ? returnedUrls.includes(url) : null,
    })),
  );
}
