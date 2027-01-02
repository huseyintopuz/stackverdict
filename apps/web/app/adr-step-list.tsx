import { AdrStepItem } from "./adr-step-item";
import { STEPS_LABEL } from "./constants";
import type { MessageStep } from "./types";

interface AdrStepListProps {
  steps: MessageStep[];
  isStreaming: boolean;
}

/** What has been done for an ADR so far. */
export function AdrStepList({ steps, isStreaming }: AdrStepListProps) {
  return (
    <ol aria-label={STEPS_LABEL} aria-live="polite" className="mb-3 space-y-1 border-l-2 border-border pl-3 text-sm">
      {steps.map((step) => (
        <AdrStepItem key={step.step} step={step} isStreaming={isStreaming} />
      ))}
    </ol>
  );
}
