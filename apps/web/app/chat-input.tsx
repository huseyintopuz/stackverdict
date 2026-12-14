import { useState, type FormEvent, type KeyboardEvent } from "react";
import { INPUT_PLACEHOLDER } from "./constants";

interface ChatInputProps {
  busy: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function ChatInput({ busy, onSend, onStop }: ChatInputProps) {
  const [input, setInput] = useState("");
  const text = input.trim();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!text || busy) return;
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
      <div className="bar">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={INPUT_PLACEHOLDER}
        />
        {busy ? (
          <button type="button" onClick={onStop}>Stop</button>
        ) : (
          <button type="submit" disabled={!text}>Ask</button>
        )}
      </div>
    </form>
  );
}
