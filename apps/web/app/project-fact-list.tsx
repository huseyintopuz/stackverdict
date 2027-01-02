import { FACTS_FULL_TEXT, FACTS_HELP, FACTS_LABEL, MAX_FACTS } from "./constants";
import { MessageMeta } from "./message-meta";
import { ProjectFactForm } from "./project-fact-form";
import { RemoveButton } from "./remove-button";
import type { ProjectFact } from "./types";

interface ProjectFactListProps {
  facts: ProjectFact[];
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
}

/** What the assistant remembers about the visitor's project. The visitor can add what it missed. */
export function ProjectFactList({ facts, onAdd, onRemove }: ProjectFactListProps) {
  return (
    <section aria-label={FACTS_LABEL} className="rounded-[10px] border border-border px-3 py-2">
      <h2 className="font-bold">{FACTS_LABEL}</h2>
      <ul>
        {facts.map(({ id, text }) => (
          <li key={id} className="flex items-start justify-between gap-2">
            <span className="min-w-0 break-words">{text}</span>
            <RemoveButton name={text} onClick={() => onRemove(id)} />
          </li>
        ))}
      </ul>
      {facts.length < MAX_FACTS ? <ProjectFactForm onAdd={onAdd} /> : <MessageMeta text={FACTS_FULL_TEXT} />}
      <MessageMeta text={FACTS_HELP} />
    </section>
  );
}
