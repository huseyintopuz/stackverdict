import { useCallback, useEffect, useState } from "react";
import { FACTS_STORAGE_KEY } from "./constants";
import { addFact, readFacts, updateFacts } from "./project-facts";
import type { FactEvent } from "./stream-event";
import type { ProjectFact } from "./types";

export interface ProjectFactsState {
  facts: ProjectFact[];
  saveFact: (event: FactEvent) => void;
  /** A fact the visitor types in. */
  addOwnFact: (text: string) => void;
  removeFact: (id: string) => void;
}

/** The facts remembered about the visitor's project, kept in step with other tabs. */
export function useProjectFacts(): ProjectFactsState {
  const [facts, setFacts] = useState<ProjectFact[]>([]);

  useEffect(() => {
    setFacts(readFacts());
    const handleStorage = ({ key }: StorageEvent): void => {
      // The key is null when another tab cleared everything.
      if (key === FACTS_STORAGE_KEY || key === null) setFacts(readFacts());
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const saveFact = useCallback((event: FactEvent) => setFacts(updateFacts((stored) => addFact(stored, event))), []);
  const addOwnFact = useCallback(
    (text: string) => saveFact({ type: "fact", id: crypto.randomUUID(), text: text.replace(/\s+/g, " ").trim(), replacesId: null }),
    [saveFact],
  );
  const removeFact = useCallback((id: string) => setFacts(updateFacts((stored) => stored.filter((fact) => fact.id !== id))), []);

  return { facts, saveFact, addOwnFact, removeFact };
}
