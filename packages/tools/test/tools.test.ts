import assert from "node:assert/strict";
import { test } from "node:test";
import { createTools } from "../src/index.js";
import type { Tool } from "../src/types.js";

interface FakeWeb {
  fetch: typeof fetch;
  requests: { url: string; headers: Headers }[];
}

/** Answers by URL; anything not listed is a 404. A number is sent as that HTTP status. */
function fakeWeb(pages: Record<string, unknown>): FakeWeb {
  const requests: FakeWeb["requests"] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, headers: new Headers(init?.headers) });
    const page = pages[url] ?? 404;
    return typeof page === "number" ? new Response("{}", { status: page }) : Response.json(page);
  };
  return { fetch: fakeFetch, requests };
}

function pick(tools: Tool[], name: string): Tool {
  const tool = tools.find((t) => t.name === name);
  assert.ok(tool);
  return tool;
}

const signal = new AbortController().signal;
const NPM = "https://registry.npmjs.org";
const REPO = "https://api.github.com/repos/pmndrs/zustand";
const repoFacts = {
  html_url: "https://github.com/pmndrs/zustand",
  full_name: "pmndrs/zustand",
  stargazers_count: 5,
  open_issues_count: 1,
  archived: false,
  pushed_at: "2026-12-27T00:00:00Z",
  license: null,
};

test("npm: returns facts with a source URL, for scoped names too", async () => {
  const web = fakeWeb({
    [`${NPM}/%40scope%2Fpkg/latest`]: { version: "2.0.0", license: "MIT" },
    [`${NPM}/-/v1/search?size=5&text=%40scope%2Fpkg`]: {
      objects: [{ package: { name: "@scope/pkg", version: "2.0.0", date: "2026-12-01" } }],
    },
    "https://api.npmjs.org/downloads/point/last-week/@scope/pkg": { downloads: 42 },
  });
  const facts = JSON.parse(await pick(createTools(web), "npm_package").run({ name: "@scope/pkg" }, signal));
  assert.equal(facts.source, "https://www.npmjs.com/package/@scope/pkg");
  assert.equal(facts.latestVersion, "2.0.0");
  assert.equal(facts.publishedAt, "2026-12-01");
  assert.equal(facts.weeklyDownloads, 42);
});

test("npm: missing extras become null, never a guess", async () => {
  const web = fakeWeb({ [`${NPM}/pkg/latest`]: { version: "1.0.0" } });
  const facts = JSON.parse(await pick(createTools(web), "npm_package").run({ name: "pkg" }, signal));
  assert.deepEqual([facts.publishedAt, facts.weeklyDownloads, facts.license], [null, null, null]);
});

test("npm: unknown packages are named in the error", async () => {
  await assert.rejects(pick(createTools(fakeWeb({})), "npm_package").run({ name: "nope" }, signal), /no package named "nope"/);
});

test("bad input is rejected before any request", async () => {
  const web = fakeWeb({});
  const tools = createTools(web);
  await assert.rejects(pick(tools, "npm_package").run({ name: "../../etc" }, signal), /Invalid input/);
  await assert.rejects(pick(tools, "github_repo").run({ owner: "a", repo: ".." }, signal), /Invalid input/);
  await assert.rejects(pick(tools, "github_repo").run({ owner: "a/b", repo: "c" }, signal), /Invalid input/);
  assert.equal(web.requests.length, 0);
});

test("github: a repository without releases still works", async () => {
  const web = fakeWeb({ [REPO]: repoFacts });
  const facts = JSON.parse(await pick(createTools(web), "github_repo").run({ owner: "pmndrs", repo: "zustand" }, signal));
  assert.equal(facts.source, "https://github.com/pmndrs/zustand");
  assert.equal(facts.latestRelease, null);
});

test("github: rate limiting is explained", async () => {
  const web = fakeWeb({ [REPO]: 403 });
  await assert.rejects(pick(createTools(web), "github_repo").run({ owner: "pmndrs", repo: "zustand" }, signal), /rate limit/);
});

test("the GitHub token goes to GitHub only", async () => {
  const web = fakeWeb({ [REPO]: repoFacts, [`${NPM}/pkg/latest`]: { version: "1.0.0" } });
  const tools = createTools({ ...web, githubToken: "secret" });
  await pick(tools, "github_repo").run({ owner: "pmndrs", repo: "zustand" }, signal);
  await pick(tools, "npm_package").run({ name: "pkg" }, signal);
  for (const { url, headers } of web.requests) {
    assert.equal(headers.has("authorization"), url.startsWith("https://api.github.com/"), url);
  }
});
