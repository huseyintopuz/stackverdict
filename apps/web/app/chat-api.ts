import { API_URL, DOCUMENT_KEY_HEADER, MAX_SENT_MESSAGES, REMAINING_HEADER, USER_KEY_HEADER } from "./constants";
import { toFreeLimitError } from "./free-limit";
import { readSSE } from "./sse";
import { parseStreamEvent, type StreamEvent } from "./stream-event";
import type { AnswerKind, ChatMessageView, ProjectFact } from "./types";

export interface ChatStreamResponse {
  /** Free answers left after this one; null when using the visitor's own key. */
  remaining: number | null;
  events: AsyncGenerator<StreamEvent>;
}

export interface ChatContext {
  kind: AnswerKind;
  /** The visitor's own provider key; empty for a free answer. */
  apiKey: string;
  /** Lets the answer search this browser's documents; null when there are none. */
  documentKey: string | null;
  /** What the visitor said about their project before; an empty list still lets the model save facts. */
  facts: ProjectFact[];
}

/** POSTs the history to the API. Throws FreeLimitError on 429, Error on other HTTP errors. */
export async function openChatStream(
  history: ChatMessageView[],
  signal: AbortSignal,
  { kind, apiKey, documentKey, facts }: ChatContext,
): Promise<ChatStreamResponse> {
  const res = await fetch(`${API_URL}/${kind}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { [USER_KEY_HEADER]: apiKey } : {}),
      ...(documentKey ? { [DOCUMENT_KEY_HEADER]: documentKey } : {}),
    },
    body: JSON.stringify({ messages: toApiMessages(history), facts }),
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

/** Drops empty or errored turns — the API rejects empty `content` — and the oldest of a long chat. */
function toApiMessages(history: ChatMessageView[]): Pick<ChatMessageView, "role" | "content">[] {
  const latest = history.filter((m) => m.content.trim() && !m.error).slice(-MAX_SENT_MESSAGES);
  // The model expects a question first.
  return latest.slice(latest.findIndex(({ role }) => role === "user")).map(({ role, content }) => ({ role, content }));
}
