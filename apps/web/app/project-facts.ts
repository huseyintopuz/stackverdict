import { z } from "zod";
import { FACTS_STORAGE_KEY, MAX_FACT_CHARS, MAX_FACTS } from "./constants";
import type { FactEvent } from "./stream-event";
import type { ProjectFact } from "./types";

const StoredFacts = z.array(z.object({ id: z.uuid(), text: z.string().min(1).max(MAX_FACT_CHARS) })).max(MAX_FACTS);

/** Facts this browser keeps about the visitor's project (ADR 0007). Unreadable data counts as none. */
export function readFacts(): ProjectFact[] {
  try {
    return StoredFacts.parse(JSON.parse(localStorage.getItem(FACTS_STORAGE_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

/** Starts from what is stored, not from what the page shows: another tab may have changed it. */
export function updateFacts(change: (facts: ProjectFact[]) => ProjectFact[]): ProjectFact[] {
  const facts = change(readFacts());
  try {
    localStorage.setItem(FACTS_STORAGE_KEY, JSON.stringify(facts));
  } catch {
    // Storage is full or blocked: the facts last until the page is closed, and the answer goes on.
  }
  return facts;
}

/** Adds a saved fact in place of the one it makes outdated. */
export function addFact(facts: ProjectFact[], { id, text, replacesId }: FactEvent): ProjectFact[] {
  const kept = facts.filter((fact) => fact.id !== replacesId && fact.text !== text);
  return [...kept, { id, text }].slice(0, MAX_FACTS);
}
