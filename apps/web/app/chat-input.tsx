import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { ChatButton } from "./chat-button";
import { ADR_COST_TEXT, INPUT_PLACEHOLDER, WRITE_ADR_TEXT } from "./constants";
import type { AnswerKind } from "./types";

interface ChatInputProps {
  busy: boolean;
  /** False while a document is being read, so the answer does not miss it. */
  canSend: boolean;
  /** False when too few free answers are left for an ADR. */
  canWriteAdr: boolean;
  onSend: (text: string, kind: AnswerKind) => void;
  onStop: () => void;
  /** Shown before the text box. */
  children: ReactNode;
}

export function ChatInput({ busy, canSend, canWriteAdr, onSend, onStop, children }: ChatInputProps) {
  const [input, setInput] = useState("");
  const text = input.trim();

  function send(kind: AnswerKind) {
    if (!text || busy || !canSend) return;
    onSend(text, kind);
    setInput("");
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    send("chat");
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
        <div className="grid auto-rows-fr gap-1.5 whitespace-nowrap">
          {busy ? (
            <ChatButton onClick={onStop}>Stop</ChatButton>
          ) : (
            <>
              <ChatButton type="submit" disabled={!text || !canSend}>
                Ask
              </ChatButton>
              <ChatButton isSecondary disabled={!text || !canSend || !canWriteAdr} title={ADR_COST_TEXT} onClick={() => send("adr")}>
                {WRITE_ADR_TEXT}
              </ChatButton>
            </>
          )}
        </div>
      </div>
    </form>
  );
}
