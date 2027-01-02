import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import type { ReadPage } from "./pages.js";

const MAX_LOOKUP_AGE_MS = 24 * 60 * 60 * 1000;
/** A package or release that does not exist is an answer too. Rate limits and server errors are not. */
const SAVED_STATUSES = [200, 404];
/** GitHub answers 403 when the hourly limit is used up, npm 429. */
const LIMIT_STATUSES = [403, 429];

function fileFor(url: string, folder: URL): URL {
  return new URL(`${createHash("sha256").update(url).digest("hex").slice(0, 16)}.txt`, folder);
}

/** Reads each page once and keeps its text, so a second run judges the same page. "" means it was unreadable. */
export async function savePages(readPage: ReadPage, folder: URL): Promise<(url: string) => Promise<string>> {
  await mkdir(folder, { recursive: true });
  const reading = new Map<string, Promise<string>>();
  const readOnce = async (url: string): Promise<string> => {
    const saved = await readFile(fileFor(url, folder), "utf8").catch(() => null);
    if (saved !== null) return saved;
    const page = (await readPage(url)) ?? "";
    await writeFile(fileFor(url, folder), page);
    return page;
  };
  return (url) => {
    const page = reading.get(url) ?? readOnce(url);
    reading.set(url, page);
    return page;
  };
}

export interface SavedLookups {
  fetch: typeof fetch;
  /** Lookups turned down by a rate limit: answers written without them are not a fair measurement. */
  refusedCount(): number;
}

/** Keeps npm and GitHub lookups for a day: runs see the same facts, and GitHub allows only 60 an hour without a token. */
export async function saveLookups(folder: URL, fetchFn: typeof fetch = fetch): Promise<SavedLookups> {
  await mkdir(folder, { recursive: true });
  let refused = 0;
  const lookUp: typeof fetch = async (input, init) => {
    const file = fileFor(String(input), folder);
    const age = await stat(file).then(({ mtimeMs }) => Date.now() - mtimeMs, () => Infinity);
    if (age < MAX_LOOKUP_AGE_MS) {
      const { status, body } = JSON.parse(await readFile(file, "utf8")) as { status: number; body: string };
      return new Response(body, { status });
    }
    const res = await fetchFn(input, init);
    const body = await res.text();
    if (SAVED_STATUSES.includes(res.status)) await writeFile(file, JSON.stringify({ status: res.status, body }));
    if (LIMIT_STATUSES.includes(res.status)) refused++;
    return new Response(body, { status: res.status });
  };
  return { fetch: lookUp, refusedCount: () => refused };
}
