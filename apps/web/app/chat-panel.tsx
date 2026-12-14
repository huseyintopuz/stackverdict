"use client";

import { ChatInput } from "./chat-input";
import { ChatMessageList } from "./chat-message-list";
import { useChatStream } from "./use-chat-stream";

export function ChatPanel() {
  const { messages, busy, send, stop } = useChatStream();
  return (
    <>
      <ChatMessageList messages={messages} busy={busy} />
      <ChatInput busy={busy} onSend={(text) => void send(text)} onStop={stop} />
    </>
  );
}
