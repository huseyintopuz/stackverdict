import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatHistory } from "../app/chat-history";
import { deleteChat, listChats, readChat, saveChat, updateChat } from "../app/chat-store";
import { CHAT_STORAGE_PREFIX, CHAT_TITLE_CHARS, MAX_STORED_CHATS } from "../app/constants";
import type { Chat, ChatMessageView } from "../app/types";

let store: Map<string, string>;
let capacity: number;
beforeEach(() => {
  store = new Map();
  capacity = Infinity;
  const storage = {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => {
      if (!store.has(key) && store.size >= capacity) throw new Error("QuotaExceededError");
      store.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
});

const chat = (question: string, updatedAt = 1, rest: ChatMessageView[] = []): Chat => ({
  id: crypto.randomUUID(),
  updatedAt,
  messages: [{ role: "user", content: question }, ...rest],
});

test("a chat comes back with its sources, quotes and saved facts", () => {
  const answer: ChatMessageView = {
    role: "assistant",
    content: "Redis.",
    meta: "model",
    sources: [{ url: "https://redis.io/", title: "Redis" }],
    passages: [{ title: "a.pdf", page: 4, quote: null, excerpt: "We use Redis." }],
    savedFacts: ["two people"],
  };
  const saved = chat("Which queue?", 1, [answer]);
  saveChat(saved);
  assert.deepEqual(readChat(saved.id), saved);
});

test("chats are listed newest first, with a short title", () => {
  saveChat(chat("old", 1));
  saveChat(chat(`new\n${"x".repeat(100)}`, 2));
  const [first, second] = listChats();
  assert.match(first?.title ?? "", /^new x+…$/);
  assert.equal(first?.title.length, CHAT_TITLE_CHARS);
  assert.equal(second?.title, "old");
});

test("the oldest chats go when there are too many or the storage is full", () => {
  for (let i = 0; i <= MAX_STORED_CHATS; i++) saveChat(chat(`q${i}`, i));
  assert.equal(listChats().length, MAX_STORED_CHATS);
  assert.ok(!listChats().some(({ title }) => title === "q0"));
  capacity = MAX_STORED_CHATS - 2;
  saveChat(chat("latest", 999));
  assert.equal(listChats()[0]?.title, "latest");
  assert.ok(!listChats().some(({ title }) => title === "q1"));
});

test("an answer that ends after its chat was deleted does not bring it back", () => {
  const deleted = chat("q");
  saveChat(deleted);
  deleteChat(deleted.id);
  updateChat(deleted);
  assert.deepEqual(listChats(), []);
});

test("an answer that never started is not stored, and unreadable entries are skipped", () => {
  const unanswered = chat("q", 1, [{ role: "assistant", content: "" }]);
  saveChat(unanswered);
  assert.equal(readChat(unanswered.id)?.messages.length, 1);
  store.set(`${CHAT_STORAGE_PREFIX}broken`, "{");
  assert.equal(listChats().length, 1);
});

test("the current chat is marked in the list", () => {
  const chats = [{ id: "1", title: "First", updatedAt: 1 }, { id: "2", title: "Second", updatedAt: 2 }];
  const html = renderToStaticMarkup(<ChatHistory chats={chats} currentId="2" onOpen={() => {}} onRemove={() => {}} />);
  assert.match(html, /aria-current="true"[^>]*>Second</);
  assert.equal(html.match(/aria-current/g)?.length, 1);
});
