import { useCallback, useEffect, useState } from "react";
import { FACTS_STORAGE_KEY } from "./constants";
import { addFact, readFacts, updateFacts } from "./project-facts";
import type { FactEvent } from "./stream-event";
import type { ProjectFact } from "./types";

export interface ProjectFactsState {
  facts: ProjectFact[];
  saveFact: (event: FactEvent) => void;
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
  const removeFact = useCallback((id: string) => setFacts(updateFacts((stored) => stored.filter((fact) => fact.id !== id))), []);

  return { facts, saveFact, removeFact };
}
