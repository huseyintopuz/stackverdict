import { ChatMessage } from "./chat-message";
import type { ChatMessageView } from "./types";

interface ChatMessageListProps {
  messages: ChatMessageView[];
  busy: boolean;
}

export function ChatMessageList({ messages, busy }: ChatMessageListProps) {
  const lastIndex = messages.length - 1;
  return (
    <>
      {messages.map((message, i) => (
        // Append-only list: the index is a stable key.
        <ChatMessage key={i} message={message} isStreaming={busy && i === lastIndex} />
      ))}
    </>
  );
}
