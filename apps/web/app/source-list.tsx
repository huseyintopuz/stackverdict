import { SOURCES_LABEL } from "./constants";
import { MarkdownLink } from "./markdown-link";
import type { MessageSource } from "./types";

interface SourceListProps {
  sources: MessageSource[];
}

/** The web pages an answer cites, below its text. */
export function SourceList({ sources }: SourceListProps) {
  return (
    <div className="mt-3 text-sm text-muted">
      <div>{SOURCES_LABEL}</div>
      <ol className="list-decimal pl-5">
        {sources.map(({ url, title }) => (
          <li key={url} className="break-words">
            <MarkdownLink href={url}>{title}</MarkdownLink> ({new URL(url).hostname})
          </li>
        ))}
      </ol>
    </div>
  );
}
