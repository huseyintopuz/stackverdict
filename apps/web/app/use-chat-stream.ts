import { useEffect, useRef, useState } from "react";
import { readDocumentKey } from "./document-key";
import { FreeLimitError } from "./free-limit";
import { readFacts } from "./project-facts";
import { streamAnswer } from "./stream-answer";
import type { FactEvent } from "./stream-event";
import type { AnswerKind, Chat, UsageState } from "./types";
import type { ChatHistoryState } from "./use-chat-history";

interface ChatStreamOptions extends Pick<ChatHistoryState, "save" | "update"> {
  apiKey: string;
  hasDocuments: boolean;
  onFact: (event: FactEvent) => void;
}

export interface ChatStream {
  chat: Chat;
  busy: boolean;
  usage: UsageState;
  send: (text: string, kind: AnswerKind) => Promise<void>;
  stop: () => void;
  /** Opens a stored chat, or an empty one. Stops an answer that is still streaming. */
  show: (chat: Chat | null) => void;
}

const createChat = (): Chat => ({ id: crypto.randomUUID(), updatedAt: 0, messages: [] });

/** The chat on screen plus one streaming request at a time; aborts it on stop, switch or unmount. */
export function useChatStream({ apiKey, hasDocuments, onFact, save, update }: ChatStreamOptions): ChatStream {
  const [chat, setChat] = useState<Chat>(createChat);
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<UsageState>({ remaining: null, limitReached: false });
  const abortRef = useRef<AbortController | null>(null);

  const stop = (): void => abortRef.current?.abort();
  useEffect(() => () => abortRef.current?.abort(), []);

  async function send(text: string, kind: AnswerKind): Promise<void> {
    if (busy) return;
    const question: Chat = { ...chat, updatedAt: Date.now(), messages: [...chat.messages, { role: "user", content: text }] };
    const abort = new AbortController();
    abortRef.current = abort;
    setBusy(true);
    save(question);
    const context = { kind, apiKey, documentKey: hasDocuments ? readDocumentKey() : null, facts: readFacts() };
    const answered = await streamAnswer(question, abort.signal, context, {
      onRemaining: (remaining) => setUsage({ remaining, limitReached: false }),
      onFact,
      onChange: (next) => setChat((shown) => (shown.id === next.id ? next : shown)),
      onError: (err) => {
        if (err instanceof FreeLimitError) setUsage({ remaining: err.remaining, limitReached: err.remaining === 0 });
      },
    });
    update(answered);
    // After a switch another answer may be streaming already.
    if (abortRef.current === abort) setBusy(false);
  }

  function show(next: Chat | null): void {
    stop();
    abortRef.current = null;
    setBusy(false);
    setChat(next ?? createChat());
  }

  return { chat, busy, usage, send, stop, show };
}
