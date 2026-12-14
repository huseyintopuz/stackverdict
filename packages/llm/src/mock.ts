import type { LLMProvider, StreamChatInput, StreamEvent } from "./types.js";

const MOCK_ANSWER =
  "**Mock answer.** This reply comes from the mock provider (`LLM_PROVIDER=mock`), " +
  "so no API call was made and nothing was billed.\n\n- Use it to test the UI, limits and streaming.\n- Set `LLM_PROVIDER=anthropic` for real answers.";
const MOCK_DELAY_MS = 30;

/** Streams a canned answer word by word. For local testing without API spend. */
export class MockProvider implements LLMProvider {
  readonly name = "mock";

  async *streamChat(input: StreamChatInput): AsyncIterable<StreamEvent> {
    const started = Date.now();
    const words = MOCK_ANSWER.split(/(?<= )/);
    for (const delta of words) {
      if (input.signal?.aborted) {
        yield { type: "error", message: "Request aborted" };
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
      yield { type: "text", delta };
    }
    yield {
      type: "done",
      model: "mock",
      latencyMs: Date.now() - started,
      stopReason: "end_turn",
      usage: { inputTokens: 0, outputTokens: words.length },
    };
  }
}
