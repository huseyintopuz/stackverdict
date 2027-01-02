import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { LLMProvider, StreamChatInput } from "@stackverdict/llm";
import type { Tool } from "@stackverdict/tools";
import { parse } from "yaml";
import { z } from "zod";
import { costOf, writeAdr } from "../adr.js";
import { answerQuestion } from "../answer.js";
import { parseEvalArgs } from "../args.js";
import { splitPages } from "../document-search.js";
import { matchesExpected, resolveExpected } from "../expected.js";
import { checkLinks, checkUrl, extractUrls, isPublicUrl } from "../links.js";
import { createPacer } from "../pacer.js";
import { summarizeLinks } from "../summary.js";
import { Question, type Accepted } from "../types.js";

const NPM_URL = "https://www.npmjs.com/package/zustand";
const npmTool: Tool = {
  name: "npm_package",
  description: "",
  inputSchema: { type: "object" },
  run: async () => JSON.stringify({ source: NPM_URL, latestVersion: "5.1.1" }),
};
const githubTool: Tool = { ...npmTool, name: "github_repo", run: async () => '{"latestRelease":{"tag":"v4.3.5"}}' };
const question = Question.parse({ id: "q", category: "c", question: "Version?", verified: true });
const one = (...values: string[]): Accepted => ({ values, needsAll: false });
const respond = (status: number): typeof fetch => async () => new Response(null, { status });

test("all datasets are valid and their ids are unique", async () => {
  const files = ["../dataset.v1.yaml", "../dataset.fresh.v0.yaml", "../dataset.documents.v0.yaml"];
  const texts = await Promise.all(files.map((f) => readFile(new URL(f, import.meta.url), "utf8")));
  const questions = texts.flatMap((text) => z.array(Question).parse(parse(text)));
  assert.equal(questions.length, 33);
  assert.equal(new Set(questions.map((q) => q.id)).size, 33);
});

test("v1 has the questions of v0, each checked against official pages", async () => {
  const [v0 = [], v1 = []] = await Promise.all(
    ["../dataset.v0.yaml", "../dataset.v1.yaml"].map(async (f) =>
      z.array(Question).parse(parse(await readFile(new URL(f, import.meta.url), "utf8"))),
    ),
  );
  assert.deepEqual(v1.map(({ id, question }) => [id, question]), v0.map(({ id, question }) => [id, question]));
  for (const { id, sources, verified } of v1) assert.ok(verified && sources.length, id);
});

test("URLs are found inside Markdown, once each, without trailing punctuation", () => {
  const text = "See [a](https://a.example/x), **https://b.example/y**. Again https://a.example/x.";
  assert.deepEqual(extractUrls(text), ["https://a.example/x", "https://b.example/y"]);
});

test("links to this machine or to IP addresses are never requested", async () => {
  for (const url of ["http://localhost:3000", "http://127.0.0.1/x", "http://169.254.169.254/", "http://[::1]/", "http://nas.local"]) {
    assert.equal(isPublicUrl(url), false, url);
    assert.equal(await checkUrl(url, () => assert.fail("must not be requested")), "unknown");
  }
});

test("a blocked site is unknown, only a missing page is dead", async () => {
  assert.equal(await checkUrl("https://a.example", respond(200)), "live");
  assert.equal(await checkUrl("https://a.example", respond(404)), "dead");
  assert.equal(await checkUrl("https://a.example", respond(403)), "unknown");
});

test("npm package pages are checked through the registry", async () => {
  const requested: string[] = [];
  const record: typeof fetch = async (url) => {
    requested.push(String(url));
    return new Response(null, { status: 200 });
  };
  await checkUrl("https://www.npmjs.com/package/@hono/node-server", record);
  await checkUrl("https://www.npmjs.com/search?q=hono", record);
  assert.deepEqual(requested, ["https://registry.npmjs.org/@hono%2fnode-server/latest", "https://www.npmjs.com/search?q=hono"]);
});

test("versions and dates match only as a whole", () => {
  assert.equal(matchesExpected("It is v5.1.1.", one("5.1.1")), true);
  assert.equal(matchesExpected("**5.1.1** today", one("5.1.1")), true);
  for (const wrong of ["15.1.1", "5.1.10", "5.1.1.2", "5.1.1-beta.0", "5x1x1"]) {
    assert.equal(matchesExpected(wrong, one("5.1.1")), false, wrong);
  }
  assert.equal(matchesExpected("20 minutes, 180 days", { values: ["20", "180"], needsAll: true }), true);
  assert.equal(matchesExpected("20 minutes", { values: ["20", "180"], needsAll: true }), false);
  assert.equal(matchesExpected("on november 12, 2026", one("November 12, 2026", "2026-11-12")), true);
});

test("expected versions come from npm and GitHub at run time", async () => {
  const tools = [npmTool, githubTool];
  assert.deepEqual(await resolveExpected({ npm: "zustand" }, tools), one("5.1.1"));
  assert.deepEqual(await resolveExpected({ github: "tailwindlabs/tailwindcss" }, tools), one("4.3.5"));
});

test("with tools: records returned URLs and flags links the model made up", async () => {
  let seen: StreamChatInput | undefined;
  const llm: LLMProvider = {
    name: "stub",
    async *streamChat(input) {
      seen = input;
      await input.tools?.[0]?.run({}, AbortSignal.timeout(1000));
      yield { type: "tool", id: "1", name: "npm_package", status: "done" };
      yield { type: "source", url: "https://found.example", title: "Found" };
      yield { type: "text", delta: `${NPM_URL} https://found.example https://invented.example` };
      yield { type: "done", model: "stub", latencyMs: 5, stopReason: "end_turn", usage: { inputTokens: 1, outputTokens: 2, webSearches: 1 } };
    },
  };
  const answer = await answerQuestion(llm, question, [npmTool]);
  assert.match(seen?.system ?? "", /You are StackVerdict/);
  assert.deepEqual(seen?.webSearch, { maxUses: 2 });
  assert.deepEqual(answer.toolCalls, ["npm_package:done"]);
  const links = await checkLinks(answer.text, answer.returnedUrls, respond(200));
  assert.deepEqual(links.map((l) => l.returned), [true, true, false]);
  assert.equal(summarizeLinks(links).returned, 2);
});

test("without tools the request stays the v0.1 baseline request", async () => {
  let seen: StreamChatInput | undefined;
  const llm: LLMProvider = {
    name: "stub",
    async *streamChat(input) {
      seen = input;
      yield { type: "error", message: "down" };
    },
  };
  assert.equal((await answerQuestion(llm, question)).error, "down");
  assert.deepEqual(Object.keys(seen ?? {}).sort(), ["maxTokens", "messages"]);
});

test("arguments: tools name the run, bad values are refused", () => {
  assert.equal(parseEvalArgs(["--", "--tools", "--dataset", "fresh"]).variant, "tools");
  const { variant, useTools } = parseEvalArgs(["--dataset", "documents", "--documents"]);
  assert.deepEqual({ variant, useTools }, { variant: "documents", useTools: true });
  assert.equal(parseEvalArgs([]).variant, "baseline");
  assert.throws(() => parseEvalArgs(["--limit", "abc"]));
  assert.throws(() => parseEvalArgs(["--variant", "../x"]));
});

test("the handbook fits the upload limits and has every page a question expects", async () => {
  const read = (file: string): Promise<string> => readFile(new URL(file, import.meta.url), "utf8");
  const text = await read("../documents/handbook.md");
  const pages = splitPages(text);
  assert.ok(pages.length <= 15 && text.length <= 20_000);
  const questions = z.array(Question).parse(parse(await read("../dataset.documents.v0.yaml")));
  for (const { id, expected_pages: expected = [] } of questions) {
    for (const page of expected) assert.ok(pages[page - 1]?.text, `${id} page ${page}`);
  }
});

test("with a document: asks the plain question, adds the search tool and records cited pages", async () => {
  let seen: StreamChatInput | undefined;
  const llm: LLMProvider = {
    name: "stub",
    async *streamChat(input) {
      seen = input;
      yield { type: "passage", title: "handbook.md", page: 6, quote: "14 days", excerpt: null };
    },
  };
  const about = { ...question, document: "handbook.md" };
  const { citedPages } = await answerQuestion(llm, about, [npmTool], { ...npmTool, name: "search_documents" });
  assert.deepEqual(citedPages, [6]);
  assert.equal(seen?.messages[0]?.content, "Version?");
  assert.deepEqual(seen?.tools?.map((t) => t.name), ["npm_package", "search_documents"]);
  assert.match(seen?.system ?? "", /uploaded documents/);
});

test("the pacer waits only when too many requests are recent", async () => {
  const pacer = createPacer(1, 200);
  const timed = async (): Promise<number> => {
    const started = Date.now();
    await pacer.wait();
    return Date.now() - started;
  };
  pacer.record();
  assert.ok((await timed()) < 100);
  pacer.record();
  assert.ok((await timed()) >= 100);
});

test("an ADR is recorded with its steps, its cost and the URLs that were really returned", async () => {
  const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000, webSearches: 1 };
  const llm: LLMProvider = {
    name: "scripted",
    async *streamChat({ webSearch }) {
      yield { type: "text", delta: "Fact https://a.dev/x [S1]" };
      if (webSearch) yield { type: "source", url: "https://a.dev/x", title: "X" };
      yield { type: "done", usage, model: "scripted", latencyMs: 1, stopReason: "end_turn" };
    },
  };
  const { text, steps, returnedUrls, usage: total } = await writeAdr(llm, question, []);
  assert.match(text, /\[\[1\]\]\(https:\/\/a\.dev\/x\)/);
  assert.deepEqual([steps.length, returnedUrls], [4, ["https://a.dev/x"]]);
  assert.equal(costOf(total).toFixed(2), "2.44");
});
