import { FACTS_HELP, FACTS_LABEL } from "./constants";
import { MessageMeta } from "./message-meta";
import { RemoveButton } from "./remove-button";
import type { ProjectFact } from "./types";

interface ProjectFactListProps {
  facts: ProjectFact[];
  onRemove: (id: string) => void;
}

/** What the assistant remembers about the visitor's project; nothing until there is a fact. */
export function ProjectFactList({ facts, onRemove }: ProjectFactListProps) {
  if (!facts.length) return null;
  return (
    <section aria-label={FACTS_LABEL} className="mb-4 rounded-[10px] border border-border px-3 py-2 text-sm">
      <h2 className="font-bold">{FACTS_LABEL}</h2>
      <ul>
        {facts.map(({ id, text }) => (
          <li key={id} className="flex items-start justify-between gap-2">
            <span className="min-w-0 break-words">{text}</span>
            <RemoveButton name={text} onClick={() => onRemove(id)} />
          </li>
        ))}
      </ul>
      <MessageMeta text={FACTS_HELP} />
    </section>
  );
}
