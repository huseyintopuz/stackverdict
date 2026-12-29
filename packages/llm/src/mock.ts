import type { LLMProvider, StreamChatInput, StreamEvent } from "./types.js";

const MOCK_ANSWER =
  "**Mock answer.** This reply comes from the mock provider (`LLM_PROVIDER=mock`), " +
  "so no API call was made and nothing was billed.\n\n- Use it to test the UI, limits and streaming.\n- Set `LLM_PROVIDER=anthropic` for real answers.\n\n" +
  "| Package | Source |\n|---|---|\n| zustand | [npm](https://www.npmjs.com/package/zustand) |";
const MOCK_DELAY_MS = 30;
const MOCK_TOOL = { type: "tool", id: "mock_tool_1", name: "mock_lookup" } as const;
const MOCK_TOOL_MS = 800;

/** Streams a canned tool call, then a canned answer word by word. For local testing without API spend. */
export class MockProvider implements LLMProvider {
  readonly name = "mock";

  async *streamChat(input: StreamChatInput): AsyncIterable<StreamEvent> {
    const started = Date.now();
    yield { ...MOCK_TOOL, status: "running" };
    await new Promise((resolve) => setTimeout(resolve, MOCK_TOOL_MS));
    yield { ...MOCK_TOOL, status: "done" };

    const words = MOCK_ANSWER.split(/(?<= )/);
    for (const delta of words) {
      if (input.signal?.aborted) {
        yield { type: "error", message: "Request aborted" };
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
      yield { type: "text", delta };
    }
    yield { type: "source", url: "https://example.com/mock-source", title: "Mock source" };
    yield {
      type: "done",
      model: "mock",
      latencyMs: Date.now() - started,
      stopReason: "end_turn",
      usage: { inputTokens: 0, outputTokens: words.length, webSearches: 0 },
    };
  }
}
