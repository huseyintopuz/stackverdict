import type { ReactNode } from "react";

interface MarkdownLinkProps {
  href?: string;
  children?: ReactNode;
}

/** A source link in an answer. Opens in a new tab so the chat (kept only in memory) is not lost. */
export function MarkdownLink({ href, children }: MarkdownLinkProps) {
  if (!href) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">
      {children}
    </a>
  );
}
