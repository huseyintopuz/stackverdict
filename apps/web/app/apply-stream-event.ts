import { TOOL_ACTIVITY_BY_NAME, TOOL_ACTIVITY_TEXT, TRUNCATED_STOP_REASON } from "./constants";
import type { DoneEvent, StreamEvent } from "./stream-event";
import type { ChatMessageView } from "./types";

/** Folds one stream event into the assistant message being streamed. */
export function applyStreamEvent(message: ChatMessageView, event: StreamEvent): ChatMessageView {
  if (event.type === "text") return { ...message, content: message.content + event.delta, activity: undefined };
  if (event.type === "tool") return { ...message, activity: TOOL_ACTIVITY_BY_NAME[event.name] ?? TOOL_ACTIVITY_TEXT };
  if (event.type === "source") {
    return { ...message, sources: [...(message.sources ?? []), { url: event.url, title: event.title }] };
  }
  if (event.type === "passage") {
    const { title, page, quote, excerpt } = event;
    return { ...message, passages: [...(message.passages ?? []), { title, page, quote, excerpt }] };
  }
  if (event.type === "fact") return { ...message, savedFacts: [...(message.savedFacts ?? []), event.text] };
  if (event.type === "done") {
    return { ...message, meta: formatMeta(event), truncated: event.stopReason === TRUNCATED_STOP_REASON };
  }
  return { ...message, error: event.message };
}

function formatMeta({ model, usage, latencyMs }: DoneEvent): string {
  const { inputTokens, outputTokens, webSearches } = usage;
  const searches = webSearches ? ` · ${webSearches} web ${webSearches === 1 ? "search" : "searches"}` : "";
  return `${model} · ${inputTokens}→${outputTokens} tokens${searches} · ${(latencyMs / 1000).toFixed(1)}s`;
}
