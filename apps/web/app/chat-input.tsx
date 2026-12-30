import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { ChatButton } from "./chat-button";
import { INPUT_PLACEHOLDER } from "./constants";

interface ChatInputProps {
  busy: boolean;
  /** False while a document is being read, so the answer does not miss it. */
  canSend: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  /** Shown before the text box. */
  children: ReactNode;
}

export function ChatInput({ busy, canSend, onSend, onStop, children }: ChatInputProps) {
  const [input, setInput] = useState("");
  const text = input.trim();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text || busy || !canSend) return;
    onSend(text);
    setInput("");
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex gap-2">
        {children}
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={INPUT_PLACEHOLDER}
          className="min-h-12 flex-1 resize-none rounded-[10px] border border-border bg-transparent p-3 text-fg"
        />
        {busy ? (
          <ChatButton onClick={onStop}>Stop</ChatButton>
        ) : (
          <ChatButton type="submit" disabled={!text || !canSend}>
            Ask
          </ChatButton>
        )}
      </div>
    </form>
  );
}
