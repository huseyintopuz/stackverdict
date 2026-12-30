import { useState } from "react";
import { DELETING_TEXT } from "./constants";
import type { DocumentView } from "./types";

interface DocumentItemProps {
  document: DocumentView;
  onRemove: (id: string) => Promise<void>;
}

export function DocumentItem({ document: { id, title }, onRemove }: DocumentItemProps) {
  const [removing, setRemoving] = useState(false);

  async function handleRemove(): Promise<void> {
    setRemoving(true);
    await onRemove(id);
    // Still here only if deleting failed, so it can be tried again.
    setRemoving(false);
  }

  return (
    <li className="flex max-w-full items-center gap-1.5 rounded-[10px] border border-border py-0.5 pr-1 pl-2.5">
      <span className="truncate text-fg" title={title}>
        {title}
      </span>
      {removing ? (
        <span role="status" className="px-1.5">
          {DELETING_TEXT}
        </span>
      ) : (
        <button type="button" onClick={handleRemove} aria-label={`Delete ${title}`} className="cursor-pointer px-1.5 text-base hover:text-danger">
          ×
        </button>
      )}
    </li>
  );
}
