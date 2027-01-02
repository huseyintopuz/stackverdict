export type ChatRole = "user" | "assistant";

export interface MessageSource {
  url: string;
  title: string;
}

/** A page of an uploaded document that an answer cites. */
export interface MessagePassage {
  title: string;
  /** Null for files without pages. */
  page: number | null;
  /** Null when the answer names the page without quoting it. */
  quote: string | null;
  /** Text the app picked from the page because there is no quote; null if nothing matched. */
  excerpt: string | null;
}

/** A chat answer, or an ADR written in several steps. */
export type AnswerKind = "chat" | "adr";

/** One step of writing an ADR. */
export interface MessageStep {
  step: string;
  status: "running" | "done" | "failed";
  /** A short result, e.g. the options that are compared. */
  detail: string | null;
}

/** One chat turn as the UI renders it. */
export interface ChatMessageView {
  role: ChatRole;
  content: string;
  meta?: string;
  /** What the assistant is doing between text; shown only while it streams. */
  activity?: string;
  /** The steps of an ADR; missing for a chat answer. */
  steps?: MessageStep[];
  /** Web pages the answer cites. */
  sources?: MessageSource[];
  /** Pages of the visitor's documents the answer cites. */
  passages?: MessagePassage[];
  /** Facts about the project saved during this answer. */
  savedFacts?: string[];
  /** The model hit its token limit, so the answer is incomplete. */
  truncated?: boolean;
  error?: string;
}

/** A conversation, as shown and as stored in the browser. */
export interface Chat {
  id: string;
  /** When the last question was asked, in ms. */
  updatedAt: number;
  messages: ChatMessageView[];
}

/** A stored chat in the side panel. */
export interface ChatSummary extends Omit<Chat, "messages"> {
  title: string;
}

/** Something the visitor said about their project, in their own words. */
export interface ProjectFact {
  id: string;
  text: string;
}

/** An uploaded document as the UI shows it. */
export interface DocumentView {
  id: string;
  title: string;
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
