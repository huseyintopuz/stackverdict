import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AnthropicProvider } from "../src/anthropic.js";
import { MAX_TOOL_ROUNDS } from "../src/constants.js";
import { runTool } from "../src/run-tool.js";
import type { LLMTool, StreamChatInput, StreamEvent } from "../src/types.js";
import { startFakeAnthropic, type FakeAnthropic, type FakeReply } from "./fake-anthropic.js";

let fake: FakeAnthropic | undefined;
afterEach(() => {
  fake?.close();
  delete process.env.ANTHROPIC_BASE_URL;
});

const messages: StreamChatInput["messages"] = [{ role: "user", content: "hi" }];
const callEcho = (toolId: string, input: unknown): FakeReply["blocks"][number] => ({ toolId, toolName: "echo", input });

function tool(run: LLMTool["run"]): LLMTool {
  return { name: "echo", description: "Echo", inputSchema: { type: "object" }, run };
}

async function ask(replies: FakeReply[], input: Partial<StreamChatInput> = {}): Promise<StreamEvent[]> {
  fake = await startFakeAnthropic(replies);
  process.env.ANTHROPIC_BASE_URL = fake.url;
  const events: StreamEvent[] = [];
  const provider = new AnthropicProvider({ apiKey: "test", model: "fake" });
  for await (const event of provider.streamChat({ messages, ...input })) events.push(event);
  return events;
}

const textOf = (events: StreamEvent[]): string => events.map((e) => (e.type === "text" ? e.delta : "")).join("");
const sentMessages = (i: number): unknown[] => fake?.requests[i]?.messages as unknown[];

test("without tools it makes one plain request", async () => {
  const events = await ask([{ stopReason: "end_turn", blocks: [{ text: "Hello" }] }]);
  assert.equal(textOf(events), "Hello");
  assert.equal(fake?.requests.length, 1);
  assert.equal(fake?.requests[0]?.tools, undefined);
});

test("runs parallel calls and sends every result back in one message", async () => {
  const events = await ask(
    [
      { stopReason: "tool_use", blocks: [{ text: "Checking." }, callEcho("a", { n: 1 }), callEcho("b", { n: 2 })] },
      { stopReason: "end_turn", blocks: [{ text: "Done." }] },
    ],
    { tools: [tool(async (input) => JSON.stringify(input))] },
  );
  assert.equal(textOf(events), "Checking.\n\nDone.");
  assert.deepEqual(
    events.flatMap((e) => (e.type === "tool" ? [`${e.id}:${e.status}`] : [])),
    ["a:running", "b:running", "a:done", "b:done"],
  );
  assert.deepEqual(sentMessages(1)[2], {
    role: "user",
    content: [
      { type: "tool_result", tool_use_id: "a", content: '{"n":1}' },
      { type: "tool_result", tool_use_id: "b", content: '{"n":2}' },
    ],
  });
  const done = events.at(-1);
  assert.ok(done?.type === "done");
  assert.deepEqual(done.usage, { inputTokens: 20, outputTokens: 10, webSearches: 0 });
});

test("a failing tool is reported to the model, not thrown", async () => {
  const events = await ask(
    [
      { stopReason: "tool_use", blocks: [callEcho("a", {})] },
      { stopReason: "end_turn", blocks: [{ text: "Sorry." }] },
    ],
    { tools: [tool(async () => Promise.reject(new Error("npm is down")))] },
  );
  assert.ok(events.some((e) => e.type === "tool" && e.status === "failed"));
  assert.deepEqual((sentMessages(1)[2] as { content: unknown[] }).content, [
    { type: "tool_result", tool_use_id: "a", content: "npm is down", is_error: true },
  ]);
  assert.equal(events.at(-1)?.type, "done");
});

test("stops after the round limit and turns tools off on the last request", async () => {
  let runs = 0;
  await ask([{ stopReason: "tool_use", blocks: [callEcho("a", {})] }], { tools: [tool(async () => String(++runs))] });
  assert.equal(fake?.requests.length, MAX_TOOL_ROUNDS + 1);
  assert.equal(runs, MAX_TOOL_ROUNDS);
  assert.deepEqual(fake?.requests.at(-1)?.tool_choice, { type: "none" });
});

test("never runs a call from an answer that was cut off", async () => {
  let runs = 0;
  const events = await ask([{ stopReason: "max_tokens", blocks: [callEcho("a", {})] }], {
    tools: [tool(async () => String(++runs))],
  });
  const done = events.at(-1);
  assert.ok(done?.type === "done");
  assert.equal(done.stopReason, "max_tokens");
  assert.equal(runs, 0);
});

test("continues a paused turn by sending the reply back", async () => {
  const events = await ask([
    { stopReason: "pause_turn", blocks: [{ text: "One, " }] },
    { stopReason: "end_turn", blocks: [{ text: "two." }] },
  ]);
  assert.equal(textOf(events), "One, two.");
  assert.equal(sentMessages(1).length, 2);
});

test("stopping during a tool ends the stream with an error event", async () => {
  const abort = new AbortController();
  const events = await ask([{ stopReason: "tool_use", blocks: [callEcho("a", {})] }], {
    signal: abort.signal,
    tools: [
      tool(() => {
        abort.abort();
        return new Promise(() => {});
      }),
    ],
  });
  assert.equal(events.at(-1)?.type, "error");
  assert.equal(fake?.requests.length, 1);
});

test("a tool that hangs times out", async () => {
  // Keeps the process alive: the timeout's own timer does not.
  const keepAlive = setTimeout(() => {}, 2_000);
  const outcome = await runTool(tool(() => new Promise(() => {})), {}, undefined, 20);
  clearTimeout(keepAlive);
  assert.equal(outcome.failed, true);
});

test("web search: shows progress, lists each cited page once and counts searches", async () => {
  const events = await ask(
    [
      {
        stopReason: "end_turn",
        blocks: [
          { text: "Let me check." },
          { searchId: "s1" },
          { searchResultFor: "s1", ok: true },
          { text: "It costs ", citeUrls: ["https://a.example"] },
          { text: "$5.", citeUrls: ["https://a.example", "https://b.example", "javascript:alert(1)"] },
        ],
      },
    ],
    { webSearch: { maxUses: 2 } },
  );
  assert.equal(textOf(events), "Let me check.\n\nIt costs $5.");
  assert.deepEqual(
    events.flatMap((e) => (e.type === "tool" ? [`${e.name}:${e.status}`] : e.type === "source" ? [e.url] : [])),
    ["web_search:running", "web_search:done", "https://a.example", "https://b.example"],
  );
  assert.deepEqual(fake?.requests[0]?.tools, [
    { type: "web_search_20260318", name: "web_search", max_uses: 2, allowed_callers: ["direct"] },
  ]);
  const done = events.at(-1);
  assert.ok(done?.type === "done");
  assert.equal(done.usage.webSearches, 1);
});

test("web search: a failed search is shown as failed and the answer goes on", async () => {
  const events = await ask(
    [{ stopReason: "end_turn", blocks: [{ searchId: "s1" }, { searchResultFor: "s1", ok: false }, { text: "Not checked." }] }],
    { webSearch: { maxUses: 2 } },
  );
  assert.ok(events.some((e) => e.type === "tool" && e.status === "failed"));
  assert.equal(textOf(events), "Not checked.");
});

test("a search next to our own tool: only our result is sent back", async () => {
  await ask(
    [
      { stopReason: "tool_use", blocks: [{ searchId: "s1" }, callEcho("a", {})] },
      { stopReason: "end_turn", blocks: [{ searchResultFor: "s1", ok: true }, { text: "Done." }] },
    ],
    { tools: [tool(async () => "ok")], webSearch: { maxUses: 2 } },
  );
  assert.deepEqual((sentMessages(1)[2] as { content: unknown[] }).content, [
    { type: "tool_result", tool_use_id: "a", content: "ok" },
  ]);
});

test("web search: pages linked in the text become sources, made-up links do not", async () => {
  const events = await ask(
    [
      {
        stopReason: "end_turn",
        blocks: [
          { searchId: "s1" },
          { searchResultFor: "s1", ok: true, urls: ["https://a.example/x", "https://unused.example"] },
          { text: "See [a](https://a.exam" },
          { text: "ple/x), again [a](https://a.example/x) and [b](https://invented.example)." },
        ],
      },
    ],
    { webSearch: { maxUses: 2 } },
  );
  assert.deepEqual(
    events.flatMap((e) => (e.type === "source" ? [`${e.title} ${e.url}`] : [])),
    ["Title of https://a.example/x https://a.example/x"],
  );
});
