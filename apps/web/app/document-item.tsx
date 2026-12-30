import type { DocumentView } from "./types";

interface DocumentItemProps {
  document: DocumentView;
  onRemove: (id: string) => void;
}

export function DocumentItem({ document: { id, title }, onRemove }: DocumentItemProps) {
  return (
    <li className="flex max-w-full items-center gap-1.5 rounded-[10px] border border-border py-0.5 pr-1 pl-2.5">
      <span className="truncate text-fg" title={title}>
        {title}
      </span>
      <button type="button" onClick={() => onRemove(id)} aria-label={`Delete ${title}`} className="cursor-pointer px-1.5 text-base hover:text-danger">
        ×
      </button>
    </li>
  );
}
