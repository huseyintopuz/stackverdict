import { EXCERPT_LABEL, PASSAGES_LABEL } from "./constants";
import type { MessagePassage } from "./types";

interface PassageListProps {
  passages: MessagePassage[];
}

/** The document pages an answer cites, each with the quote, or else text the app picked from the page. */
export function PassageList({ passages }: PassageListProps) {
  return (
    <div className="mt-3 text-sm text-muted">
      <div>{PASSAGES_LABEL}</div>
      <ol className="list-decimal pl-5">
        {passages.map(({ title, page, quote, excerpt }) => (
          <li key={`${title}:${page}`} className="break-words">
            <span className="text-fg">{page === null ? title : `${title}, page ${page}`}</span>
            {quote && `: “${quote}”`}
            {!quote && excerpt && (
              <span className="block">
                {EXCERPT_LABEL} {excerpt}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
