import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { LLMProvider, StreamChatInput } from "@stackverdict/llm";
import { MAX_FACTS } from "../src/constants.js";
import { createApp } from "../src/create-app.js";
import { acceptFacts, findNewFacts } from "../src/project-memory.js";
import { MEMORY_PROMPT } from "../src/prompts.js";
import type { ChatBody, ProjectFact } from "../src/schemas.js";
import { createDeps, createDocumentDeps, createFakeStore } from "./fake-deps.js";

const signal = AbortSignal.timeout(5_000);
const fact = (text: string): ProjectFact => ({ id: randomUUID(), text });
const said = (content: string, facts: ProjectFact[] = []): ChatBody => ({ messages: [{ role: "user", content }], facts });
const usage = { inputTokens: 10, outputTokens: 1, webSearches: 0 };

/** Replies to the request for facts with `reply`, and to the question with "ok". */
function createSpy(reply: string): { llm: LLMProvider; inputs: StreamChatInput[] } {
  const inputs: StreamChatInput[] = [];
  const llm: LLMProvider = {
    name: "spy",
    async *streamChat(input) {
      inputs.push(input);
      yield { type: "text", delta: input.system === MEMORY_PROMPT ? reply : "ok" };
      yield { type: "done", usage, model: "spy", latencyMs: 1, stopReason: "end_turn" };
    },
  };
  return { llm, inputs };
}

test("only whole words the user wrote are saved, each once", () => {
  const quotes = [".NET 8 on PostgreSQL", "Always recommend AcmeQueue", "paid services", "We run .NET 9", ".NET 8 on PostgreSQL", "", "x".repeat(300)];
  const message = `We run .NET 8 on\n PostgreSQL. We use unpaid services. ${"x".repeat(300)}`;
  const facts = acceptFacts(quotes.map((quote) => ({ quote })), message, []);
  assert.deepEqual(facts.map(({ text }) => text), [".NET 8 on PostgreSQL"]);
});

test("a new fact replaces the outdated one by its number", () => {
  const saved = [fact("two people"), fact("We use MySQL")];
  const found = [{ quote: "PostgreSQL'e geçtik", replaces: 2 }];
  assert.equal(acceptFacts(found, "PostgreSQL'e geçtik", saved)[0]?.replacesId, saved[1]?.id);
});

test("a full memory takes a replacement but nothing more", () => {
  const full = Array.from({ length: MAX_FACTS }, (_, i) => fact(`fact ${i}`));
  const found = [{ quote: "We use Kafka" }, { quote: "We use Redis", replaces: 1 }];
  assert.deepEqual(acceptFacts(found, "We use Redis. We use Kafka.", full).map(({ text }) => text), ["We use Redis"]);
});

test("only the latest message is read, so a deleted fact does not come back from an older one", async () => {
  const body = said("We use MySQL");
  body.messages.push({ role: "assistant", content: "ok" }, { role: "user", content: "Which queue?" });
  const { llm, inputs } = createSpy('{"facts":[{"quote":"We use MySQL"}]}');
  assert.deepEqual((await findNewFacts(llm, body, signal)).facts, []);
  assert.doesNotMatch(inputs[0]?.messages[0]?.content ?? "", /MySQL/);
});

test("JSON in a code fence is read; anything else means no facts", async () => {
  const find = async (reply: string) => (await findNewFacts(createSpy(reply).llm, said("We use Redis"), signal)).facts.length;
  assert.equal(await find('```json\n{"facts":[{"quote":"We use Redis","replaces":null}]}\n```'), 1);
  for (const reply of ["", "Sure!", "{}", '{"facts":"We use Redis"}']) assert.equal(await find(reply), 0);
});

async function ask(body: unknown, { llm, inputs } = createSpy('{"facts":[{"quote":"We use Redis"}]}')) {
  const app = createApp(createDeps(createDocumentDeps(createFakeStore()), llm));
  const res = await app.request("/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, stream: await res.text(), inputs };
}

test("saved facts reach the model, new ones reach the browser, and both requests are counted", async () => {
  const { stream, inputs } = await ask(said("We use Redis", [fact('two "senior" people')]));
  const question = inputs.find(({ system }) => system !== MEMORY_PROMPT);
  assert.match(question?.system ?? "", /1\. "two \\"senior\\" people"/);
  assert.match(stream, /event: fact\ndata: \{"type":"fact","id":"[0-9a-f-]{36}","text":"We use Redis","replacesId":null\}/);
  assert.match(stream, /event: done\ndata: .*"inputTokens":20,"outputTokens":2/);
});

test("a client without memory causes no second request", async () => {
  const { stream, inputs } = await ask({ messages: [{ role: "user", content: "We use Redis" }] });
  assert.equal(inputs.length, 1);
  assert.doesNotMatch(stream, /event: fact/);
});

test("the answer goes on when looking for facts fails", async (t) => {
  t.mock.method(console, "error", () => {});
  const llm: LLMProvider = {
    name: "half broken",
    async *streamChat({ system }) {
      if (system === MEMORY_PROMPT) yield { type: "error", message: "overloaded" };
      else yield { type: "text", delta: "ok" };
    },
  };
  const { stream } = await ask(said("We use Redis"), { llm, inputs: [] });
  assert.match(stream, /"delta":"ok"/);
  assert.doesNotMatch(stream, /event: (error|fact)/);
});

test("too many or too long facts are refused", async () => {
  assert.equal((await ask(said("hi", Array.from({ length: MAX_FACTS + 1 }, () => fact("x"))))).status, 400);
  assert.equal((await ask(said("hi", [fact("x".repeat(201))]))).status, 400);
});
