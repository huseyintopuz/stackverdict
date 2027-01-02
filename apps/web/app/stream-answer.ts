import { applyStreamEvent } from "./apply-stream-event";
import { openChatStream, type ChatContext } from "./chat-api";
import type { FactEvent } from "./stream-event";
import type { Chat, ChatMessageView } from "./types";

interface AnswerCallbacks {
  onRemaining: (remaining: number) => void;
  onFact: (event: FactEvent) => void;
  /** The chat with the answer so far. */
  onChange: (chat: Chat) => void;
  onError: (error: unknown) => void;
}

/**
 * Streams the answer to the chat's last question. Never throws. Returns the chat as far as it got, so
 * it can be stored even if the visitor has opened another one meanwhile.
 */
export async function streamAnswer(
  question: Chat,
  signal: AbortSignal,
  context: ChatContext,
  { onRemaining, onFact, onChange, onError }: AnswerCallbacks,
): Promise<Chat> {
  let answer: ChatMessageView = { role: "assistant", content: "" };
  const withAnswer = (): Chat => ({ ...question, messages: [...question.messages, answer] });
  onChange(withAnswer());
  try {
    const { remaining, events } = await openChatStream(question.messages, signal, context);
    if (remaining !== null) onRemaining(remaining);
    for await (const event of events) {
      if (event.type === "fact") onFact(event);
      answer = applyStreamEvent(answer, event);
      onChange(withAnswer());
    }
  } catch (err) {
    onError(err);
    if (!signal.aborted) answer = { ...answer, error: err instanceof Error ? err.message : String(err) };
    onChange(withAnswer());
  }
  return withAnswer();
}
