import assert from "node:assert/strict";
import { test } from "node:test";
import { MemoryUsageLimiter } from "@stackverdict/limits";
import type { LLMProvider, StreamChatInput } from "@stackverdict/llm";
import { createApp } from "../src/create-app.js";
import { MEMORY_PROMPT } from "../src/prompts.js";
import type { AppDeps } from "../src/types.js";
import { createDeps } from "./fake-deps.js";

const usage = { inputTokens: 10, outputTokens: 1, webSearches: 0 };
const USER_KEY = "sk-ant-test-0123456789";

/** Says `step N` for the Nth request of the workflow, and fails at request `failAt`. */
function createSpy(failAt = 0): { llm: LLMProvider; inputs: StreamChatInput[] } {
  const inputs: StreamChatInput[] = [];
  const llm: LLMProvider = {
    name: "spy",
    async *streamChat(input) {
      const isMemory = input.system === MEMORY_PROMPT;
      if (!isMemory && inputs.push(input) === failAt) {
        yield { type: "error", message: "overloaded" };
        return;
      }
      yield { type: "text", delta: isMemory ? '{"facts":[{"quote":"We run .NET 8"}]}' : `step ${inputs.length}` };
      yield { type: "done", usage, model: "spy", latencyMs: 1, stopReason: "end_turn" };
    },
  };
  return { llm, inputs };
}

function createAsk(llm: LLMProvider, overrides: Partial<AppDeps> = {}) {
  const limiter = new MemoryUsageLimiter({ perVisitor: 5, perDay: 100, windowMs: 60_000 });
  const app = createApp({ ...createDeps(undefined, llm), limiter, ...overrides });
  return async (path: string, body: object = {}, headers: Record<string, string> = {}) => {
    const messages = [{ role: "user", content: "We run .NET 8. Which job library?" }];
    const init = { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ messages, ...body }) };
    const res = await app.request(path, init);
    return { res, text: await res.text() };
  };
}

test("an ADR streams its steps, its text and new project facts", async () => {
  const { llm, inputs } = createSpy();
  const { res, text } = await createAsk(llm)("/adr", { facts: [{ id: crypto.randomUUID(), text: "two people" }] });
  assert.equal(res.status, 200);
  assert.equal(text.match(/event: step\n/g)?.length, 8);
  assert.match(text, /event: step\ndata: \{"type":"step","step":"plan","status":"running","detail":null\}/);
  assert.match(text, /event: text\ndata: .*step 4/);
  assert.match(text, /event: fact\ndata: .*We run \.NET 8/);
  // Four steps and the search for facts.
  assert.match(text, /event: done\ndata: .*"inputTokens":50,"outputTokens":5/);
  assert.match(inputs[0]?.messages[0]?.content ?? "", /two people/);
});

test("an ADR takes two free answers, and is refused when only one is left", async () => {
  const ask = createAsk(createSpy().llm);
  const left = async (path: string) => (await ask(path)).res.headers.get("X-Free-Answers-Remaining");
  assert.deepEqual([await left("/adr"), await left("/adr")], ["3", "1"]);
  const { res, text } = await ask("/adr");
  assert.equal(res.status, 429);
  assert.ok(Number(res.headers.get("Retry-After")) > 0);
  const { error, scope, remaining, needed } = JSON.parse(text);
  assert.deepEqual({ error, scope, remaining, needed }, { error: "free_limit_reached", scope: "visitor", remaining: 1, needed: 2 });
  assert.equal(await left("/chat"), "0");
});

test("free answers come back only when nothing was done yet", async () => {
  for (const [failAt, expected] of [[1, "3"], [2, "1"]] as const) {
    const { llm } = createSpy(failAt);
    const ask = createAsk(llm);
    assert.match((await ask("/adr")).text, /event: error\ndata: .*overloaded/);
    assert.equal((await ask("/adr")).res.headers.get("X-Free-Answers-Remaining"), expected);
  }
});

test("a visitor key pays for the whole ADR and skips the limit", async () => {
  const own = createSpy();
  const server = createSpy();
  const limiter = new MemoryUsageLimiter({ perVisitor: 0, perDay: 0, windowMs: 60_000 });
  const ask = createAsk(server.llm, { limiter, createUserProvider: () => own.llm });
  const { res, text } = await ask("/adr", { facts: [] }, { "X-User-Api-Key": USER_KEY });
  assert.equal(res.status, 200);
  assert.equal(own.inputs.length, 4);
  assert.equal(server.inputs.length, 0);
  assert.doesNotMatch(text, new RegExp(USER_KEY));
  assert.equal((await ask("/adr", {}, { "X-User-Api-Key": "short" })).res.status, 400);
});

test("an invalid body costs nothing, and only the web app may call from a browser", async () => {
  const { llm, inputs } = createSpy();
  const ask = createAsk(llm);
  const { res } = await ask("/adr", { messages: [] }, { Origin: "https://web.example" });
  assert.equal(res.status, 400);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "https://web.example");
  assert.equal(inputs.length, 0);
  assert.equal((await ask("/adr")).res.headers.get("X-Free-Answers-Remaining"), "3");
});
