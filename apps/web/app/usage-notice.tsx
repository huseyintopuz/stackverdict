import { useState } from "react";
import { ApiKeyForm } from "./api-key-form";
import { ADR_COST_TEXT } from "./constants";
import { LinkButton } from "./link-button";
import type { UsageState } from "./types";

interface UsageNoticeProps {
  usage: UsageState;
  hasKey: boolean;
  onSaveKey: (key: string) => void;
  onClearKey: () => void;
}

export function UsageNotice({ usage, hasKey, onSaveKey, onClearKey }: UsageNoticeProps) {
  /** Null until the visitor opens or closes the form; it then opens by itself at the limit. */
  const [formChoice, setFormChoice] = useState<boolean | null>(null);
  const { remaining, limitReached } = usage;
  const isFormOpen = formChoice ?? limitReached;

  function handleSave(key: string) {
    setFormChoice(null);
    onSaveKey(key);
  }

  if (hasKey) {
    return (
      <p className="mb-2 text-xs text-muted">
        Using your own API key · <LinkButton onClick={onClearKey}>Remove key</LinkButton>
      </p>
    );
  }

  const status = limitReached ? "No free answers left." : `${formatRemaining(remaining)} ${ADR_COST_TEXT}`;
  return (
    <div className="mb-2 text-xs text-muted">
      {status}{" "}
      <LinkButton onClick={() => setFormChoice(!isFormOpen)} isExpanded={isFormOpen}>
        {isFormOpen ? "Close" : "Use your own API key"}
      </LinkButton>
      {isFormOpen && <ApiKeyForm onSave={handleSave} onClose={() => setFormChoice(false)} />}
    </div>
  );
}

function formatRemaining(remaining: number | null): string {
  if (remaining === null) return "Free demo answers available.";
  return `${remaining} free ${remaining === 1 ? "answer" : "answers"} left.`;
}
