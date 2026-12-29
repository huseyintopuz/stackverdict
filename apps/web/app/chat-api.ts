import { API_URL, REMAINING_HEADER, USER_KEY_HEADER } from "./constants";
import { toFreeLimitError } from "./free-limit";
import { readSSE } from "./sse";
import { parseStreamEvent, type StreamEvent } from "./stream-event";
import type { ChatMessageView } from "./types";

export interface ChatStreamResponse {
  /** Free answers left after this one; null when using the visitor's own key. */
  remaining: number | null;
  events: AsyncGenerator<StreamEvent>;
}

/** POSTs the history to the API. Throws FreeLimitError on 429, Error on other HTTP errors. */
export async function openChatStream(
  history: ChatMessageView[],
  signal: AbortSignal,
  apiKey: string,
): Promise<ChatStreamResponse> {
  const res = await fetch(`${API_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(apiKey ? { [USER_KEY_HEADER]: apiKey } : {}) },
    body: JSON.stringify({ messages: toApiMessages(history) }),
    signal,
  });
  if (res.status === 429) throw await toFreeLimitError(res);
  if (!res.ok || !res.body) throw new Error(`API error ${res.status}`);

  const remaining = res.headers.get(REMAINING_HEADER);
  return { remaining: remaining === null ? null : Number(remaining), events: readEvents(res.body) };
}

async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  for await (const { data } of readSSE(body)) {
    const event = parseStreamEvent(data);
    if (event) yield event;
  }
}

/** Drops empty or errored turns — the API rejects empty `content`. */
function toApiMessages(history: ChatMessageView[]): Pick<ChatMessageView, "role" | "content">[] {
  return history.filter((m) => m.content.trim() && !m.error).map(({ role, content }) => ({ role, content }));
}
