import { PENDING_TEXT, SAVED_FACTS_LABEL, TRUNCATED_TEXT } from "./constants";
import { MessageMarkdown } from "./message-markdown";
import { MessageMeta } from "./message-meta";
import { PassageList } from "./passage-list";
import { SourceList } from "./source-list";
import type { ChatMessageView } from "./types";

interface ChatMessageProps {
  message: ChatMessageView;
  isStreaming: boolean;
}

export function ChatMessage({ message, isStreaming }: ChatMessageProps) {
  const { role, content, activity, sources, passages, savedFacts, error, meta, truncated } = message;
  const progress = isStreaming ? activity : undefined;
  return (
    <div className="border-b border-border py-3 leading-[1.55]">
      <div className="mb-1 text-xs tracking-[.04em] text-muted uppercase">{role}</div>
      {role === "user" && <div className="break-words whitespace-pre-wrap">{content}</div>}
      {role === "assistant" && content && <MessageMarkdown text={content} />}
      {passages && <PassageList passages={passages} />}
      {sources && <SourceList sources={sources} />}
      {savedFacts && <MessageMeta text={`${SAVED_FACTS_LABEL} ${savedFacts.map((fact) => `“${fact}”`).join(", ")}`} />}
      {isStreaming && !content && !progress && PENDING_TEXT}
      {progress && <MessageMeta text={progress} />}
      {error && <MessageMeta text={error} isError />}
      {truncated && <MessageMeta text={TRUNCATED_TEXT} isError />}
      {meta && <MessageMeta text={meta} />}
    </div>
  );
}
