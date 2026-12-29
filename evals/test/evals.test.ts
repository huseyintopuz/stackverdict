import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { LLMProvider, StreamChatInput } from "@stackverdict/llm";
import type { Tool } from "@stackverdict/tools";
import { parse } from "yaml";
import { z } from "zod";
import { answerQuestion } from "../answer.js";
import { parseEvalArgs } from "../args.js";
import { matchesExpected, resolveExpected } from "../expected.js";
import { checkLinks, checkUrl, extractUrls, isPublicUrl } from "../links.js";
import { summarizeLinks } from "../summary.js";
import { Question } from "../types.js";

const NPM_URL = "https://www.npmjs.com/package/zustand";
const npmTool: Tool = {
  name: "npm_package",
  description: "",
  inputSchema: { type: "object" },
  run: async () => JSON.stringify({ source: NPM_URL, latestVersion: "5.1.1" }),
};
const githubTool: Tool = { ...npmTool, name: "github_repo", run: async () => '{"latestRelease":{"tag":"v4.3.5"}}' };
const question = Question.parse({ id: "q", category: "c", question: "Version?", verified: true });
const respond = (status: number): typeof fetch => async () => new Response(null, { status });

test("both datasets are valid and their ids are unique", async () => {
  const files = ["../dataset.v0.yaml", "../dataset.fresh.v0.yaml"];
  const texts = await Promise.all(files.map((f) => readFile(new URL(f, import.meta.url), "utf8")));
  const questions = texts.flatMap((text) => z.array(Question).parse(parse(text)));
  assert.equal(questions.length, 25);
  assert.equal(new Set(questions.map((q) => q.id)).size, 25);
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
  assert.equal(matchesExpected("It is v5.1.1.", ["5.1.1"]), true);
  assert.equal(matchesExpected("**5.1.1** today", ["5.1.1"]), true);
  for (const wrong of ["15.1.1", "5.1.10", "5.1.1.2", "5.1.1-beta.0", "5x1x1"]) {
    assert.equal(matchesExpected(wrong, ["5.1.1"]), false, wrong);
  }
  assert.equal(matchesExpected("on november 12, 2026", ["November 12, 2026", "2026-11-12"]), true);
});

test("expected versions come from npm and GitHub at run time", async () => {
  const tools = [npmTool, githubTool];
  assert.deepEqual(await resolveExpected({ npm: "zustand" }, tools), ["5.1.1"]);
  assert.deepEqual(await resolveExpected({ github: "tailwindlabs/tailwindcss" }, tools), ["4.3.5"]);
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
  assert.equal(parseEvalArgs([]).variant, "baseline");
  assert.throws(() => parseEvalArgs(["--limit", "abc"]));
  assert.throws(() => parseEvalArgs(["--variant", "../x"]));
});
