import { useState } from "react";
import { ApiKeyForm } from "./api-key-form";
import { LinkButton } from "./link-button";
import type { UsageState } from "./types";

interface UsageNoticeProps {
  usage: UsageState;
  hasKey: boolean;
  onSaveKey: (key: string) => void;
  onClearKey: () => void;
}

export function UsageNotice({ usage, hasKey, onSaveKey, onClearKey }: UsageNoticeProps) {
  const [formOpen, setFormOpen] = useState(false);
  const { remaining, limitReached } = usage;

  if (hasKey) {
    return (
      <p className="mb-2 text-xs text-muted">
        Using your own API key · <LinkButton onClick={onClearKey}>Remove key</LinkButton>
      </p>
    );
  }

  const status = limitReached ? "No free answers left." : formatRemaining(remaining);
  return (
    <div className="mb-2 text-xs text-muted">
      {status} <LinkButton onClick={() => setFormOpen(true)}>Use your own API key</LinkButton>
      {(formOpen || limitReached) && <ApiKeyForm onSave={onSaveKey} />}
    </div>
  );
}

function formatRemaining(remaining: number | null): string {
  if (remaining === null) return "Free demo answers available.";
  return `${remaining} free ${remaining === 1 ? "answer" : "answers"} left.`;
}
