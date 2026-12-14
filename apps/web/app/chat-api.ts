import { API_URL } from "./constants";
import { readSSE } from "./sse";
import { parseStreamEvent, type StreamEvent } from "./stream-event";
import type { ChatMessageView } from "./types";

/** POSTs the history to the API and yields its stream events. Throws on HTTP errors. */
export async function* streamChat(history: ChatMessageView[], signal: AbortSignal): AsyncGenerator<StreamEvent> {
  const res = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: toApiMessages(history) }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`API error ${res.status}`);

  for await (const { data } of readSSE(res.body)) yield parseStreamEvent(data);
}

/** Drops empty or errored turns — the API rejects empty `content`. */
function toApiMessages(history: ChatMessageView[]): Pick<ChatMessageView, "role" | "content">[] {
  return history.filter((m) => m.content.trim() && !m.error).map(({ role, content }) => ({ role, content }));
}
