export type ChatRole = "user" | "assistant";

/** One chat turn as the UI renders it. */
export interface ChatMessageView {
  role: ChatRole;
  content: string;
  meta?: string;
  error?: string;
}

/** One raw Server-Sent Event: the event name and its (joined) data lines. */
export interface SseMessage {
  event: string;
  data: string;
}
