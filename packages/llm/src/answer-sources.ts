import { MAX_QUOTE_CHARS } from "./constants.js";
import type { Passage, StreamEvent } from "./types.js";

/** What has been shown so far in one answer, across all of its requests. */
export interface AnswerState {
  text: string;
  /** A tool ran since the last text, so the next text starts a new paragraph. */
  needsBreak: boolean;
  /** Title by URL of every page the searches returned. */
  foundPages: Map<string, string>;
  /** Every document passage the tools returned, by id. */
  foundPassages: Map<string, Passage>;
  /** Keys of the sources already sent, so each is listed once. */
  cited: Set<string>;
}

export function createAnswerState(): AnswerState {
  return { text: "", needsBreak: false, foundPages: new Map(), foundPassages: new Map(), cited: new Set() };
}

/**
 * The model often links pages in its text instead of sending citations. Only pages a search
 * really returned count, so a URL the model made up never becomes a source.
 */
export function* linkedSources(state: AnswerState): Generator<StreamEvent> {
  for (const [url] of state.text.matchAll(/https?:\/\/[^\s<>()[\]"]+/g)) {
    const title = state.foundPages.get(url);
    if (title !== undefined) yield* sourceEvent(url, title, state);
  }
}

export function* sourceEvent(url: string, title: string | null, { cited }: AnswerState): Generator<StreamEvent> {
  if (cited.has(url) || !/^https?:\/\//i.test(url)) return;
  cited.add(url);
  yield { type: "source", url, title: title || url };
}

export function* passageEvent(id: string, quote: string, { cited, foundPassages }: AnswerState): Generator<StreamEvent> {
  const passage = foundPassages.get(id);
  if (!passage) return;
  const { title, page } = passage;
  const key = JSON.stringify([title, page]);
  if (cited.has(key)) return;
  cited.add(key);
  yield { type: "passage", title, page, quote: shorten(quote.trim()) };
}

function shorten(text: string): string {
  return text.length > MAX_QUOTE_CHARS ? `${text.slice(0, MAX_QUOTE_CHARS - 1).trimEnd()}…` : text;
}
