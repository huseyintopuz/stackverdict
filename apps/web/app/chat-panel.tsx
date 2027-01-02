"use client";

import { useState, type ReactNode } from "react";
import { ChatComposer } from "./chat-composer";
import { ChatHistory } from "./chat-history";
import { ChatMessageList } from "./chat-message-list";
import { readChat } from "./chat-store";
import { NEW_CHAT_TEXT } from "./constants";
import { ProjectFactList } from "./project-fact-list";
import { SidePanel } from "./side-panel";
import type { Chat } from "./types";
import { useApiKey } from "./use-api-key";
import { useChatHistory } from "./use-chat-history";
import { useChatStream } from "./use-chat-stream";
import { useDocuments } from "./use-documents";
import { useProjectFacts } from "./use-project-facts";

interface ChatPanelProps {
  /** Shown above the messages. */
  children: ReactNode;
}

export function ChatPanel({ children }: ChatPanelProps) {
  const keys = useApiKey();
  const files = useDocuments();
  const { facts, saveFact, addOwnFact, removeFact } = useProjectFacts();
  const { chats, save, update, remove } = useChatHistory();
  const stream = useChatStream({ apiKey: keys.apiKey, hasDocuments: files.documents.length > 0, onFact: saveFact, save, update });
  const { chat, busy, show } = stream;
  const [isPanelOpen, setPanelOpen] = useState(false);

  function open(next: Chat | null): void {
    setPanelOpen(false);
    show(next);
    window.scrollTo(0, 0);
  }

  function handleOpen(id: string): void {
    // Opening it again would stop an answer that is still streaming.
    if (id === chat.id) setPanelOpen(false);
    else open(readChat(id));
  }

  function handleRemove(id: string): void {
    remove(id);
    if (id === chat.id) open(null);
  }

  return (
    <div className="md:pl-72">
      <SidePanel isOpen={isPanelOpen} onToggle={setPanelOpen}>
        <button type="button" onClick={() => open(null)} className="cursor-pointer rounded-[10px] border border-border px-3 py-2 text-left font-bold">
          {NEW_CHAT_TEXT}
        </button>
        <ProjectFactList facts={facts} onAdd={addOwnFact} onRemove={removeFact} />
        <ChatHistory chats={chats} currentId={chat.id} onOpen={handleOpen} onRemove={handleRemove} />
      </SidePanel>
      <main className="mx-auto max-w-190 px-4 pt-6 pb-72">
        {children}
        <ChatMessageList messages={chat.messages} busy={busy} />
      </main>
      <ChatComposer keys={keys} files={files} stream={stream} />
    </div>
  );
}
