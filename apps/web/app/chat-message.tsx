import { PENDING_TEXT, TRUNCATED_TEXT } from "./constants";
import { MessageMeta } from "./message-meta";
import type { ChatMessageView } from "./types";

interface ChatMessageProps {
  message: ChatMessageView;
  isStreaming: boolean;
}

export function ChatMessage({ message, isStreaming }: ChatMessageProps) {
  const { role, content, error, meta, truncated } = message;
  return (
    <div className="border-b border-border py-3 leading-[1.55] whitespace-pre-wrap">
      <div className="mb-1 text-xs tracking-[.04em] text-muted uppercase">{role}</div>
      {content || (isStreaming ? PENDING_TEXT : "")}
      {error && <MessageMeta text={error} isError />}
      {truncated && <MessageMeta text={TRUNCATED_TEXT} isError />}
      {meta && <MessageMeta text={meta} />}
    </div>
  );
}
