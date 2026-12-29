export type ChatRole = "user" | "assistant";

export interface MessageSource {
  url: string;
  title: string;
}

/** One chat turn as the UI renders it. */
export interface ChatMessageView {
  role: ChatRole;
  content: string;
  meta?: string;
  /** What the assistant is doing between text; shown only while it streams. */
  activity?: string;
  /** Web pages the answer cites. */
  sources?: MessageSource[];
  /** The model hit its token limit, so the answer is incomplete. */
  truncated?: boolean;
  error?: string;
}

/** One raw Server-Sent Event: the event name and its (joined) data lines. */
export interface SseMessage {
  event: string;
  data: string;
}

/** Free-answer status for the visitor, from the API's response header / 429 body. */
export interface UsageState {
  /** Free answers left in the current window; null until the API has told us. */
  remaining: number | null;
  limitReached: boolean;
}
