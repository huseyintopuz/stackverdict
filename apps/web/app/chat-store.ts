import { z } from "zod";
import { CHAT_STORAGE_PREFIX, CHAT_TITLE_CHARS, MAX_STORED_CHATS } from "./constants";
import type { Chat, ChatMessageView, ChatSummary } from "./types";

const StoredMessage: z.ZodType<ChatMessageView> = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  meta: z.string().optional(),
  steps: z
    .array(z.object({ step: z.string(), status: z.enum(["running", "done", "failed"]), detail: z.string().nullable() }))
    .optional(),
  sources: z.array(z.object({ url: z.url({ protocol: /^https?$/ }), title: z.string() })).optional(),
  passages: z
    .array(z.object({ title: z.string(), page: z.number().nullable(), quote: z.string().nullable(), excerpt: z.string().nullable() }))
    .optional(),
  savedFacts: z.array(z.string()).optional(),
  truncated: z.boolean().optional(),
  error: z.string().optional(),
});
const StoredChat = z.object({ id: z.uuid(), updatedAt: z.number(), messages: z.array(StoredMessage).min(1) });

/** One storage entry per chat, so tabs writing different chats cannot overwrite each other (ADR 0007). */
const keyOf = (id: string): string => CHAT_STORAGE_PREFIX + id;

/** Null if it was deleted or cannot be read. */
export function readChat(id: string): Chat | null {
  return parseChat(localStorage.getItem(keyOf(id)));
}

/** Newest first. */
export function listChats(): ChatSummary[] {
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "");
  return keys
    .filter((key) => key.startsWith(CHAT_STORAGE_PREFIX))
    .flatMap((key) => parseChat(localStorage.getItem(key)) ?? [])
    .map(({ id, updatedAt, messages }) => ({ id, updatedAt, title: toTitle(messages) }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Keeps the newest chats. When the browser's storage is full, older ones make room. */
export function saveChat(chat: Chat): void {
  const others = listChats().filter(({ id }) => id !== chat.id);
  for (const { id } of others.splice(MAX_STORED_CHATS - 1)) deleteChat(id);
  while (!tryToStore(chat)) {
    const oldest = others.pop();
    if (!oldest) return;
    deleteChat(oldest.id);
  }
}

/** For the end of an answer: a chat that was deleted meanwhile stays deleted. */
export function updateChat(chat: Chat): void {
  if (localStorage.getItem(keyOf(chat.id)) !== null) saveChat(chat);
}

export function deleteChat(id: string): void {
  localStorage.removeItem(keyOf(id));
}

function tryToStore(chat: Chat): boolean {
  // An answer that has not started yet is not worth keeping: reopened, it would look stuck.
  const messages = chat.messages.filter(({ role, content, error }) => role === "user" || content || error);
  try {
    localStorage.setItem(keyOf(chat.id), JSON.stringify({ ...chat, messages }));
    return true;
  } catch {
    return false;
  }
}

function parseChat(stored: string | null): Chat | null {
  try {
    return StoredChat.parse(JSON.parse(stored ?? "null"));
  } catch {
    return null;
  }
}

function toTitle(messages: ChatMessageView[]): string {
  const question = messages[0]?.content.replace(/\s+/g, " ").trim() ?? "";
  return question.length > CHAT_TITLE_CHARS ? `${question.slice(0, CHAT_TITLE_CHARS - 1).trimEnd()}…` : question;
}
