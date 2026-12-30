import { TOOL_TIMEOUT_MS } from "./constants.js";
import { withTimeout } from "./signals.js";
import type { LLMTool, Passage } from "./types.js";

export interface ToolOutcome {
  content: string | Passage[];
  failed: boolean;
}

/** Runs one tool call. Never throws: every failure becomes text the model can react to. */
export async function runTool(
  tool: LLMTool | undefined,
  input: unknown,
  signal?: AbortSignal,
  timeoutMs: number = TOOL_TIMEOUT_MS,
): Promise<ToolOutcome> {
  if (!tool) return { content: "Unknown tool", failed: true };
  const combined = withTimeout(signal, AbortSignal.timeout(timeoutMs));
  try {
    // The race also covers tools that ignore the signal.
    const content = await Promise.race([tool.run(input, combined), rejectOnAbort(combined)]);
    return { content, failed: false };
  } catch (err) {
    return { content: err instanceof Error ? err.message : String(err), failed: true };
  }
}

function rejectOnAbort(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    const fail = (): void => reject(new Error("Tool was stopped or timed out"));
    if (signal.aborted) fail();
    else signal.addEventListener("abort", fail, { once: true });
  });
}
