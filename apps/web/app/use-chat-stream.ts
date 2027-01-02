import { useCallback, useEffect, useRef, useState } from "react";
import { applyStreamEvent } from "./apply-stream-event";
import { openChatStream } from "./chat-api";
import { readDocumentKey } from "./document-key";
import { FreeLimitError } from "./free-limit";
import { readFacts } from "./project-facts";
import type { FactEvent } from "./stream-event";
import type { ChatMessageView, UsageState } from "./types";

interface ChatStreamOptions {
  apiKey: string;
  hasDocuments: boolean;
  onFact: (event: FactEvent) => void;
}

export interface ChatStream {
  messages: ChatMessageView[];
  busy: boolean;
  usage: UsageState;
  send: (text: string) => Promise<void>;
  stop: () => void;
}

/** Chat history plus one streaming request at a time; aborts it on stop or unmount. */
export function useChatStream({ apiKey, hasDocuments, onFact }: ChatStreamOptions): ChatStream {
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<UsageState>({ remaining: null, limitReached: false });
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patchLast = useCallback((fn: (m: ChatMessageView) => ChatMessageView) => {
    setMessages((prev) => {
      const last = prev.at(-1);
      return last ? [...prev.slice(0, -1), fn(last)] : prev;
    });
  }, []);

  const run = useCallback(
    async (history: ChatMessageView[], signal: AbortSignal) => {
      const documentKey = hasDocuments ? readDocumentKey() : null;
      const { remaining, events } = await openChatStream(history, signal, { apiKey, documentKey, facts: readFacts() });
      if (remaining !== null) setUsage({ remaining, limitReached: false });
      for await (const event of events) {
        if (event.type === "fact") onFact(event);
        patchLast((m) => applyStreamEvent(m, event));
      }
    },
    [apiKey, hasDocuments, onFact, patchLast],
  );

  const send = useCallback(
    async (text: string) => {
      if (busy) return;
      const history: ChatMessageView[] = [...messages, { role: "user", content: text }];
      setMessages([...history, { role: "assistant", content: "" }]);
      setBusy(true);
      const abort = new AbortController();
      abortRef.current = abort;
      try {
        await run(history, abort.signal);
      } catch (err) {
        if (err instanceof FreeLimitError) setUsage({ remaining: 0, limitReached: true });
        if (!abort.signal.aborted) patchLast((m) => ({ ...m, error: err instanceof Error ? err.message : String(err) }));
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [busy, messages, patchLast, run],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { messages, busy, usage, send, stop };
}
