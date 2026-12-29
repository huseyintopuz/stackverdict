import assert from "node:assert/strict";
import { test } from "node:test";
import { parseStreamEvent } from "../app/stream-event";

test("an event type from a newer API is skipped, not shown as an error", () => {
  assert.equal(parseStreamEvent('{"type":"something_new","x":1}'), null);
});

test("a broken event of a known type is still an error", () => {
  assert.equal(parseStreamEvent('{"type":"text"}')?.type, "error");
  assert.equal(parseStreamEvent('{"nope":true}')?.type, "error");
});

test("done events from an API without web search still parse", () => {
  const event = parseStreamEvent('{"type":"done","model":"m","latencyMs":1,"usage":{"inputTokens":1,"outputTokens":2}}');
  assert.ok(event?.type === "done");
  assert.equal(event.usage.webSearches, 0);
});
