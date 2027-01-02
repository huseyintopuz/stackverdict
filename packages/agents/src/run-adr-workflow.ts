import type { LLMProvider } from "@stackverdict/llm";
import { WORKFLOW_TIMEOUT_MS } from "./constants.js";
import { createAdrGraph } from "./graph.js";
import type { AdrStateValue } from "./state.js";
import type { AdrInput, WorkflowEvent } from "./types.js";

/** Plans, researches, compares and writes one ADR. Like a provider it never throws: it yields an `error` event. */
export async function* runAdrWorkflow(llm: LLMProvider, input: AdrInput): AsyncGenerator<WorkflowEvent> {
  const { now = new Date(), timeoutMs = WORKFLOW_TIMEOUT_MS } = input;
  const started = Date.now();
  const timeout = AbortSignal.timeout(timeoutMs);
  const stopped = new AbortController();
  const signal = AbortSignal.any([timeout, stopped.signal, ...(input.signal ? [input.signal] : [])]);
  let state: Partial<AdrStateValue> = {};
  try {
    const stream = await createAdrGraph({ llm, input, now, signal }).stream({}, { signal, streamMode: ["custom", "values"] });
    for await (const [mode, chunk] of stream) {
      if (mode === "custom") yield chunk as WorkflowEvent;
      else state = chunk as AdrStateValue;
    }
    const { usage, model = "", stopReason = null } = state;
    if (!usage) throw new Error("The workflow ended without a result");
    yield { type: "done", usage, model, stopReason, latencyMs: Date.now() - started };
  } catch (err) {
    const isTooSlow = timeout.aborted && !input.signal?.aborted;
    const message = err instanceof Error ? err.message : String(err);
    yield { type: "error", message: isTooSlow ? "Writing the ADR took too long and was stopped. Please try again." : message };
  } finally {
    // Also reached when the reader stops early: the model must not go on working for nobody.
    stopped.abort();
  }
}
