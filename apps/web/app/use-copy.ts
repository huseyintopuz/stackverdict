import { useEffect, useState } from "react";
import { COPIED_TEXT_MS } from "./constants";

type CopyState = "idle" | "copied" | "failed";

const LABELS: Record<CopyState, string> = { idle: "Copy", copied: "Copied", failed: "Copying is blocked" };

interface Copy {
  /** For the button: says for a moment how it went. */
  label: string;
  copy: (text: string) => Promise<void>;
}

export function useCopy(): Copy {
  const [state, setState] = useState<CopyState>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), COPIED_TEXT_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return { label: LABELS[state], copy };
}
