import { useCallback, useEffect, useRef, useState } from "react";
import { applyStreamEvent } from "./apply-stream-event";
import { streamChat } from "./chat-api";
import type { ChatMessageView } from "./types";

export interface ChatStream {
  messages: ChatMessageView[];
  busy: boolean;
  send: (text: string) => Promise<void>;
  stop: () => void;
}

/** Chat history plus one streaming request at a time; aborts it on stop or unmount. */
export function useChatStream(): ChatStream {
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patchLast = useCallback((fn: (m: ChatMessageView) => ChatMessageView) => {
    setMessages((prev) => {
      const last = prev.at(-1);
      return last ? [...prev.slice(0, -1), fn(last)] : prev;
    });
  }, []);

  const send = useCallback(
    async (text: string) => {
      if (busy) return;
      const history: ChatMessageView[] = [...messages, { role: "user", content: text }];
      setMessages([...history, { role: "assistant", content: "" }]);
      setBusy(true);
      const abort = new AbortController();
      abortRef.current = abort;
      try {
        for await (const event of streamChat(history, abort.signal)) patchLast((m) => applyStreamEvent(m, event));
      } catch (err) {
        if (!abort.signal.aborted) patchLast((m) => ({ ...m, error: String(err) }));
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [busy, messages, patchLast],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { messages, busy, send, stop };
}
