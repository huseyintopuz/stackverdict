import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AnthropicProvider } from "../src/anthropic.js";
import type { StreamChatInput, StreamEvent } from "../src/types.js";
import { startFakeAnthropic, type FakeAnthropic, type FakeReply } from "./fake-anthropic.js";

let fake: FakeAnthropic | undefined;
afterEach(() => {
  fake?.close();
  delete process.env.ANTHROPIC_BASE_URL;
});

async function ask(replies: FakeReply[], answerTimeoutMs: number, input: Partial<StreamChatInput> = {}): Promise<StreamEvent[]> {
  fake = await startFakeAnthropic(replies);
  process.env.ANTHROPIC_BASE_URL = fake.url;
  const provider = new AnthropicProvider({ apiKey: "test", model: "fake", answerTimeoutMs });
  const events: StreamEvent[] = [];
  for await (const event of provider.streamChat({ messages: [{ role: "user", content: "hi" }], ...input })) events.push(event);
  return events;
}

const stuck: FakeReply = { stopReason: "end_turn", blocks: [{ text: "Half an ans" }], hangs: true };

test("an answer that never finishes is stopped, keeping the text so far", { timeout: 5_000 }, async () => {
  const events = await ask([stuck], 1_500);
  assert.deepEqual(events.map((e) => e.type), ["text", "error"]);
  const last = events.at(-1);
  assert.match(last?.type === "error" ? last.message : "", /took too long/);
  assert.equal(fake?.requests.length, 1);
});

test("the time limit covers all rounds together, not each one", { timeout: 5_000 }, async () => {
  const slow = (): Promise<string> => new Promise((resolve) => setTimeout(() => resolve("ok"), 150));
  const events = await ask([{ stopReason: "tool_use", blocks: [{ toolId: "a", toolName: "slow", input: {} }] }], 350, {
    tools: [{ name: "slow", description: "", inputSchema: { type: "object" }, run: slow }],
  });
  const last = events.at(-1);
  assert.match(last?.type === "error" ? last.message : "", /took too long/);
});

test("the visitor's stop is not reported as a time-out", { timeout: 5_000 }, async () => {
  const events = await ask([stuck], 3_000, { signal: AbortSignal.timeout(100) });
  const last = events.at(-1);
  assert.ok(last?.type === "error");
  assert.doesNotMatch(last.message, /took too long/);
});

/**
 * The API counts earlier searches only when a follow-up request ends with nothing but tool
 * results and searches are direct calls. Breaking either would allow 2 searches per round.
 */
test("one search limit covers the whole answer", async () => {
  const tools = [{ name: "echo", description: "", inputSchema: { type: "object" as const }, run: async () => "ok" }];
  await ask(
    [
      { stopReason: "tool_use", blocks: [{ searchId: "s" }, { searchResultFor: "s", ok: true }, { toolId: "a", toolName: "echo", input: {} }] },
      { stopReason: "end_turn", blocks: [{ text: "Done." }] },
    ],
    3_000,
    { tools, webSearch: { maxUses: 2 } },
  );
  const [first, second] = fake?.requests ?? [];
  assert.deepEqual(second?.tools, first?.tools);
  const search = (second?.tools as Record<string, unknown>[]).find((t) => t.name === "web_search");
  assert.deepEqual([search?.max_uses, search?.allowed_callers], [2, ["direct"]]);
  const last = (second?.messages as { role: string; content: { type: string }[] }[]).at(-1);
  assert.equal(last?.role, "user");
  assert.ok(last?.content.every((block) => block.type === "tool_result"));
});
