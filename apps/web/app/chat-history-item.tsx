import { useState } from "react";
import { LinkButton } from "./link-button";
import { RemoveButton } from "./remove-button";
import type { ChatSummary } from "./types";

interface ChatHistoryItemProps {
  chat: ChatSummary;
  isCurrent: boolean;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
}

/** A deleted chat cannot be brought back, so deleting takes a second click. */
export function ChatHistoryItem({ chat: { id, title }, isCurrent, onOpen, onRemove }: ChatHistoryItemProps) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className={`flex items-center gap-1 rounded-[10px] border pl-2 ${isCurrent ? "border-border" : "border-transparent"}`}>
      <button
        type="button"
        onClick={() => onOpen(id)}
        aria-current={isCurrent || undefined}
        title={title}
        className="min-w-0 flex-1 cursor-pointer truncate py-1.5 text-left hover:underline"
      >
        {title}
      </button>
      {confirming ? (
        <span className="flex shrink-0 gap-2 pr-2 text-xs">
          <LinkButton onClick={() => onRemove(id)}>Delete</LinkButton>
          <LinkButton onClick={() => setConfirming(false)}>Keep</LinkButton>
        </span>
      ) : (
        <RemoveButton name={title} onClick={() => setConfirming(true)} />
      )}
    </li>
  );
}
