import type { LLMProvider, StreamChatInput, StreamEvent, Usage } from "@stackverdict/llm";
import type { StepReply } from "./types.js";

export const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0, webSearches: 0 };

type StepOutput = Exclude<StreamEvent, { type: "done" | "error" }>;

/** One model call. Throws when it fails or says nothing: the steps after it would only make things up. */
export async function runStep(
  llm: LLMProvider,
  input: StreamChatInput,
  onEvent: (event: StepOutput) => void = () => {},
): Promise<StepReply> {
  const reply: StepReply = { text: "", usage: NO_USAGE, model: "", stopReason: null };
  for await (const event of llm.streamChat(input)) {
    if (event.type === "error") throw new Error(event.message);
    if (event.type === "done") {
      reply.usage = event.usage;
      reply.model = event.model;
      reply.stopReason = event.stopReason;
      continue;
    }
    if (event.type === "text") reply.text += event.delta;
    onEvent(event);
  }
  if (!reply.text.trim()) throw new Error("The model returned no text. Please try again.");
  return reply;
}

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    webSearches: a.webSearches + b.webSearches,
  };
}
