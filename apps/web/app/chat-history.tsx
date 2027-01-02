import { ChatHistoryItem } from "./chat-history-item";
import { CHATS_HELP, CHATS_LABEL } from "./constants";
import { MessageMeta } from "./message-meta";
import type { ChatSummary } from "./types";

interface ChatHistoryProps {
  chats: ChatSummary[];
  currentId: string;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
}

/** Earlier chats, newest first; nothing until there is one. */
export function ChatHistory({ chats, currentId, onOpen, onRemove }: ChatHistoryProps) {
  if (!chats.length) return null;
  return (
    <nav aria-label={CHATS_LABEL}>
      <h2 className="mb-1 font-bold">{CHATS_LABEL}</h2>
      <ul>
        {chats.map((chat) => (
          <ChatHistoryItem key={chat.id} chat={chat} isCurrent={chat.id === currentId} onOpen={onOpen} onRemove={onRemove} />
        ))}
      </ul>
      <MessageMeta text={CHATS_HELP} />
    </nav>
  );
}
