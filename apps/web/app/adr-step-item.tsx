import { STEP_LABELS } from "./constants";
import type { MessageStep } from "./types";

interface AdrStepItemProps {
  step: MessageStep;
  isStreaming: boolean;
}

/** How each status looks; `stopped` is a step that was running when the stream ended. */
const STATUS = {
  running: { mark: "●", text: "running", className: "animate-pulse motion-reduce:animate-none" },
  done: { mark: "✓", text: "done", className: "text-muted" },
  failed: { mark: "✕", text: "failed", className: "text-danger" },
  stopped: { mark: "–", text: "stopped", className: "text-muted" },
};

export function AdrStepItem({ step: { step, status, detail }, isStreaming }: AdrStepItemProps) {
  const { mark, text, className } = STATUS[status === "running" && !isStreaming ? "stopped" : status];
  return (
    <li className={`break-words ${className}`}>
      <span aria-hidden className="inline-block w-5">
        {mark}
      </span>
      {STEP_LABELS[step] ?? step}
      <span className="sr-only">: {text}</span>
      {detail && <span className="text-muted"> · {detail}</span>}
    </li>
  );
}
