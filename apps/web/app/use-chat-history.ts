import { useCallback, useEffect, useState } from "react";
import { deleteChat, listChats, saveChat, updateChat } from "./chat-store";
import { CHAT_STORAGE_PREFIX } from "./constants";
import type { Chat, ChatSummary } from "./types";

export interface ChatHistoryState {
  chats: ChatSummary[];
  save: (chat: Chat) => void;
  /** Like save, but does not bring back a deleted chat. */
  update: (chat: Chat) => void;
  remove: (id: string) => void;
}

/** The chats this browser keeps, in step with other tabs. */
export function useChatHistory(): ChatHistoryState {
  const [chats, setChats] = useState<ChatSummary[]>([]);

  useEffect(() => {
    setChats(listChats());
    const handleStorage = ({ key }: StorageEvent): void => {
      // The key is null when another tab cleared everything.
      if (key === null || key.startsWith(CHAT_STORAGE_PREFIX)) setChats(listChats());
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const save = useCallback((chat: Chat) => {
    saveChat(chat);
    setChats(listChats());
  }, []);
  const update = useCallback((chat: Chat) => {
    updateChat(chat);
    setChats(listChats());
  }, []);
  const remove = useCallback((id: string) => {
    deleteChat(id);
    setChats(listChats());
  }, []);

  return { chats, save, update, remove };
}
