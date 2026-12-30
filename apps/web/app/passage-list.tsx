import { PASSAGES_LABEL } from "./constants";
import type { MessagePassage } from "./types";

interface PassageListProps {
  passages: MessagePassage[];
}

/** The document pages an answer cites, each with the quoted text if there is one. */
export function PassageList({ passages }: PassageListProps) {
  return (
    <div className="mt-3 text-sm text-muted">
      <div>{PASSAGES_LABEL}</div>
      <ol className="list-decimal pl-5">
        {passages.map(({ title, page, quote }) => (
          <li key={`${title}:${page}`} className="break-words">
            <span className="text-fg">{page === null ? title : `${title}, page ${page}`}</span>
            {quote && `: “${quote}”`}
          </li>
        ))}
      </ol>
    </div>
  );
}
