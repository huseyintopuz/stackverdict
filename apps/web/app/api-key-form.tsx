import { useState, type FormEvent, type KeyboardEvent } from "react";
import { ChatButton } from "./chat-button";
import { API_KEY_HELP, API_KEY_PLACEHOLDER } from "./constants";

interface ApiKeyFormProps {
  onSave: (key: string) => void;
  onClose: () => void;
}

export function ApiKeyForm({ onSave, onClose }: ApiKeyFormProps) {
  const [draft, setDraft] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (draft.trim()) onSave(draft);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") onClose();
  }

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="mt-2 flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          type="password"
          autoComplete="off"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={API_KEY_PLACEHOLDER}
          aria-label="Your Anthropic API key"
          className="flex-1 rounded-[10px] border border-border bg-transparent px-3 py-2 text-fg"
        />
        <ChatButton type="submit" disabled={!draft.trim()}>
          Use key
        </ChatButton>
      </div>
      <p className="text-xs text-muted">{API_KEY_HELP}</p>
    </form>
  );
}
