import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { toFileName } from "../app/adr-file";
import { applyStreamEvent } from "../app/apply-stream-event";
import { ChatMessage } from "../app/chat-message";
import { FreeLimitError } from "../app/free-limit";
import { streamAnswer } from "../app/stream-answer";
import { parseStreamEvent, type StreamEvent } from "../app/stream-event";
import type { ChatMessageView } from "../app/types";

const noop = (): void => {};
const callbacks = { onRemaining: noop, onFact: noop, onChange: noop, onError: noop };
const context = { kind: "adr" as const, apiKey: "", documentKey: null, facts: [] };
const question = { id: "1", updatedAt: 1, messages: [{ role: "user" as const, content: "q" }] };

const step = (name: string, status: string, detail: string | null = null): StreamEvent => {
  const event = parseStreamEvent(JSON.stringify({ type: "step", step: name, status, detail }));
  assert.ok(event);
  return event;
};
const fold = (events: StreamEvent[]): ChatMessageView => events.reduce(applyStreamEvent, { role: "assistant", content: "" });
const render = (message: ChatMessageView, isStreaming: boolean): string =>
  renderToStaticMarkup(<ChatMessage message={message} isStreaming={isStreaming} />);

test("each step is shown once, with its latest status and result", () => {
  const message = fold([step("plan", "running"), step("plan", "done", "Hangfire · Quartz.NET"), step("research", "running")]);
  assert.deepEqual(message.steps?.map(({ status }) => status), ["done", "running"]);
  assert.match(render(message, true), /Plan<span[^>]*>: done<\/span>.*Hangfire · Quartz\.NET.*Research<span[^>]*>: running/);
  // Stopped or reloaded: nothing is running any more.
  assert.match(render(message, false), /Research<span[^>]*>: stopped/);
});

test("only a finished ADR can be copied or downloaded", () => {
  const done: StreamEvent = { type: "done", model: "m", latencyMs: 1, usage: { inputTokens: 1, outputTokens: 1, webSearches: 0 } };
  const adr = fold([step("write", "running"), { type: "text", delta: "# Jobs" }]);
  assert.doesNotMatch(render(adr, true), /Download/);
  assert.match(render(applyStreamEvent(adr, done), false), /Download \.md/);
  assert.doesNotMatch(render({ role: "assistant", content: "Hi", meta: "m" }, false), /Download/);
});

test("numbered citations become links", () => {
  const html = render({ role: "assistant", content: "Active [[1]](https://github.com/a/b)." }, false);
  assert.match(html, /<a href="https:\/\/github\.com\/a\/b"[^>]*>\[1\]<\/a>/);
});

test("the file name comes from the title", () => {
  assert.equal(toFileName("# Background jobs: Hangfire?\n\ntext"), "adr-background-jobs-hangfire.md");
  assert.equal(toFileName("# İş kuyruğu seçimi\n"), "adr-is-kuyrugu-secimi.md");
  assert.equal(toFileName("no title"), "adr.md");
});

test("with too few free answers left for an ADR, the rest can still be used", async (t) => {
  const body = { error: "free_limit_reached", scope: "visitor", remaining: 1, needed: 2, retryAfterSeconds: 7200 };
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json(body, { status: 429 }));
  let error: unknown;
  const { messages } = await streamAnswer(question, new AbortController().signal, context, { ...callbacks, onError: (err) => (error = err) });
  assert.match(String((mock.mock.calls[0]?.arguments as unknown[])[0]), /\/adr$/);
  assert.ok(error instanceof FreeLimitError && error.remaining === 1);
  assert.match(messages.at(-1)?.error ?? "", /An ADR uses 2 free answers.*~2h/);
});
