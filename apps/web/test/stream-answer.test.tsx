import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { MAX_SENT_MESSAGES } from "../app/constants";
import { streamAnswer } from "../app/stream-answer";
import type { Chat, ChatMessageView } from "../app/types";

const context = { kind: "chat" as const, apiKey: "", documentKey: null, facts: [] };
const noop = (): void => {};
const callbacks = { onRemaining: noop, onFact: noop, onChange: noop, onError: noop };
const question: Chat = { id: "1", updatedAt: 1, messages: [{ role: "user", content: "q" }] };

/** The body sends one piece of text, then waits for the abort. */
function mockOpenStream(t: TestContext): void {
  t.mock.method(globalThis, "fetch", async (_url: string, { signal }: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('event: text\ndata: {"type":"text","delta":"Half"}\n\n'));
        signal?.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")));
      },
    });
    return new Response(body);
  });
}

test("a stopped answer is returned as far as it got, without an error", async (t) => {
  mockOpenStream(t);
  const abort = new AbortController();
  const onChange = ({ messages }: Chat): void => {
    if (messages.at(-1)?.content) abort.abort();
  };
  const { messages } = await streamAnswer(question, abort.signal, context, { ...callbacks, onChange });
  assert.deepEqual(messages.at(-1), { role: "assistant", content: "Half", activity: undefined });
});

test("a failed request becomes an error on the answer", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 500 }));
  const { messages } = await streamAnswer(question, new AbortController().signal, context, callbacks);
  assert.equal(messages.at(-1)?.error, "API error 500");
});

test("a long chat is cut to what the API accepts and still starts with a question", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(""));
  const long = Array.from({ length: MAX_SENT_MESSAGES + 1 }, (_, i): ChatMessageView => ({ role: i % 2 ? "assistant" : "user", content: `${i}` }));
  await streamAnswer({ ...question, messages: long }, new AbortController().signal, context, callbacks);
  const init = mock.mock.calls[0]?.arguments as unknown as [string, { body: string }];
  const { messages } = JSON.parse(init[1].body) as { messages: ChatMessageView[] };
  assert.deepEqual([messages.length, messages[0]?.content, messages.at(-1)?.content], [MAX_SENT_MESSAGES - 1, "2", `${MAX_SENT_MESSAGES}`]);
});
