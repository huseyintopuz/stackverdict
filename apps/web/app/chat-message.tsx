import { PENDING_TEXT } from "./constants";
import { MessageMeta } from "./message-meta";
import type { ChatMessageView } from "./types";

interface ChatMessageProps {
  message: ChatMessageView;
  isStreaming: boolean;
}

export function ChatMessage({ message, isStreaming }: ChatMessageProps) {
  const { role, content, error, meta } = message;
  return (
    <div className="msg">
      <div className="role">{role}</div>
      {content || (isStreaming ? PENDING_TEXT : "")}
      {error && <MessageMeta text={error} isError />}
      {meta && <MessageMeta text={meta} />}
    </div>
  );
}
