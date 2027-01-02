import type { Tool } from "@stackverdict/tools";
import { htmlToText } from "./html-text.js";
import { isPublicUrl } from "./links.js";

const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
const MAX_PAGE_BYTES = 5_000_000;
/** Less text than this is a login wall or a page that only scripts can draw. */
const MIN_PAGE_CHARS = 500;

const NPM_PAGE = /^https:\/\/(?:www\.)?npmjs\.com\/package\/((?:@[^/?#]+\/)?[^/?#]+)\/?$/;
const GITHUB_REPO = /^https:\/\/github\.com\/([^/?#]+)\/([^/?#]+)\/?$/;

/** Reads the page behind a link as text, or returns null when it cannot be read. */
export type ReadPage = (url: string) => Promise<string | null>;

/**
 * npm blocks scripts and GitHub draws some facts with scripts, so those pages are read through the
 * same lookups the model had.
 */
export function createPageReader(tools: Tool[], fetchFn: typeof fetch = fetch): ReadPage {
  const lookUp = async (name: string, input: unknown): Promise<string> => {
    const tool = tools.find((t) => t.name === name);
    return tool ? tool.run(input, AbortSignal.timeout(TIMEOUT_MS)).catch(() => "") : "";
  };
  return async (url) => {
    const [, npmName] = NPM_PAGE.exec(url) ?? [];
    const [, owner, repo] = GITHUB_REPO.exec(url) ?? [];
    const [facts, text] = await Promise.all([
      npmName ? lookUp("npm_package", { name: npmName }) : owner && repo ? lookUp("github_repo", { owner, repo }) : "",
      fetchText(npmName ? `https://unpkg.com/${npmName}/README.md` : url, fetchFn).catch(() => ""),
    ]);
    return [facts, text.length >= MIN_PAGE_CHARS ? text : ""].filter(Boolean).join("\n") || null;
  };
}

/** Follows redirects itself: each hop has to be a public host, because the links are model-written. */
async function fetchText(url: string, fetchFn: typeof fetch): Promise<string> {
  let target = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicUrl(target)) return "";
    const res = await fetchFn(target, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; source-check)", Accept: "text/html,text/plain,*/*" },
    });
    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.body?.cancel();
      target = new URL(location, target).href;
      continue;
    }
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/text|json|xml/.test(type)) {
      await res.body?.cancel();
      return "";
    }
    const body = await readCapped(res);
    return /html/.test(type) ? htmlToText(body) : body;
  }
  return "";
}

async function readCapped(res: Response): Promise<string> {
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for await (const chunk of res.body ?? []) {
    text += decoder.decode(chunk, { stream: true });
    bytes += chunk.length;
    if (bytes > MAX_PAGE_BYTES) break;
  }
  return text;
}
