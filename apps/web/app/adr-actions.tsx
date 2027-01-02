import { downloadMarkdown, toFileName } from "./adr-file";
import { LinkButton } from "./link-button";
import { useCopy } from "./use-copy";

interface AdrActionsProps {
  markdown: string;
}

/** Takes a finished ADR out of the chat. */
export function AdrActions({ markdown }: AdrActionsProps) {
  const { label, copy } = useCopy();
  return (
    <div className="mt-3 flex gap-4 text-sm">
      <LinkButton onClick={() => void copy(markdown)}>{label}</LinkButton>
      <LinkButton onClick={() => downloadMarkdown(toFileName(markdown), markdown)}>Download .md</LinkButton>
    </div>
  );
}
