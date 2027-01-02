import { AdrActions } from "./adr-actions";
import { AdrStepList } from "./adr-step-list";
import { ADR_TRUNCATED_TEXT, PENDING_TEXT, SAVED_FACTS_LABEL, TRUNCATED_TEXT } from "./constants";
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
  const { role, content, activity, steps, sources, passages, savedFacts, error, meta, truncated } = message;
  const progress = isStreaming ? activity : undefined;
  return (
    <div className="border-b border-border py-3 leading-[1.55]">
      <div className="mb-1 text-xs tracking-[.04em] text-muted uppercase">{role}</div>
      {role === "user" && <div className="break-words whitespace-pre-wrap">{content}</div>}
      {steps && <AdrStepList steps={steps} isStreaming={isStreaming} />}
      {role === "assistant" && content && <MessageMarkdown text={content} />}
      {passages && <PassageList passages={passages} />}
      {sources && <SourceList sources={sources} />}
      {savedFacts && <MessageMeta text={`${SAVED_FACTS_LABEL} ${savedFacts.map((fact) => `“${fact}”`).join(", ")}`} />}
      {isStreaming && !content && !progress && !steps && PENDING_TEXT}
      {progress && <MessageMeta text={progress} />}
      {error && <MessageMeta text={error} isError />}
      {truncated && <MessageMeta text={steps ? ADR_TRUNCATED_TEXT : TRUNCATED_TEXT} isError />}
      {meta && <MessageMeta text={meta} />}
      {/* Only a finished ADR has meta; half of one is not worth a file. */}
      {steps && meta && <AdrActions markdown={content} />}
    </div>
  );
}
