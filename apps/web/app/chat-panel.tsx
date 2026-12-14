"use client";

import { ChatInput } from "./chat-input";
import { ChatMessageList } from "./chat-message-list";
import { UsageNotice } from "./usage-notice";
import { useApiKey } from "./use-api-key";
import { useChatStream } from "./use-chat-stream";

export function ChatPanel() {
  const { apiKey, saveKey, clearKey } = useApiKey();
  const { messages, busy, usage, send, stop } = useChatStream(apiKey);
  return (
    <>
      <ChatMessageList messages={messages} busy={busy} />
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-bg">
        <div className="mx-auto max-w-190 px-4 py-3">
          <UsageNotice usage={usage} hasKey={apiKey !== ""} onSaveKey={saveKey} onClearKey={clearKey} />
          <ChatInput busy={busy} onSend={(text) => void send(text)} onStop={stop} />
        </div>
      </div>
    </>
  );
}
