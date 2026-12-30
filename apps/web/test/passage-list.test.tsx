import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { applyStreamEvent } from "../app/apply-stream-event";
import { ChatMessage } from "../app/chat-message";
import { parseStreamEvent } from "../app/stream-event";

test("a cited page is shown with its quote, and document text is not HTML", () => {
  const event = parseStreamEvent('{"type":"passage","title":"policy.pdf","page":4,"quote":"<b>30 days</b>"}');
  assert.ok(event?.type === "passage");
  const message = applyStreamEvent({ role: "assistant", content: "Answer" }, event);
  const html = renderToStaticMarkup(<ChatMessage message={message} isStreaming={false} />);
  assert.match(html, /policy\.pdf, page 4/);
  assert.match(html, /&lt;b&gt;30 days/);
});
