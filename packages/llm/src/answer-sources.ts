import { MAX_QUOTE_CHARS } from "./constants.js";
import { pickExcerpt } from "./page-excerpt.js";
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
 * The model often names its sources in the text instead of sending citations. Only what a search
 * really returned counts, so a URL or page the model made up never becomes a source.
 */
export function* namedSources(state: AnswerState): Generator<StreamEvent> {
  for (const [url] of state.text.matchAll(/https?:\/\/[^\s<>()[\]"]+/g)) {
    const title = state.foundPages.get(url);
    if (title !== undefined) yield* sourceEvent(url, title, state);
  }
  const isOnlyDocument = new Set([...state.foundPassages.values()].map(({ title }) => title)).size === 1;
  for (const [id, passage] of state.foundPassages) {
    const isNamedIn = (text: string): boolean => namesPage(text, passage) || (isOnlyDocument && namesBarePage(text, passage));
    if (!isNamedIn(state.text)) continue;
    const samePage = [...state.foundPassages.values()].filter((p) => p.title === passage.title && p.page === passage.page);
    const claims = [...state.text.split("\n").filter(isNamedIn), state.text];
    yield* passageEvent(id, { quote: null, excerpt: pickExcerpt(claims, samePage) }, state);
  }
}

/** Matches "policy.pdf, page 4" in any language ("sayfa 4"): the title, at most one word, the number. */
function namesPage(text: string, { title, page }: Passage): boolean {
  if (page === null) return text.includes(title);
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${escaped}[\`"*_]*,?\\s*\\p{L}*\\.?\\s*${page}(?!\\d)`, "u").test(text);
}

/** Matches "the handbook (page 4)", without the file name. Only safe when one document was found. */
function namesBarePage(text: string, { page }: Passage): boolean {
  return page !== null && new RegExp(`(?<!\\p{L})(?:page|sayfa)\\s+${page}(?!\\d)`, "iu").test(text);
}

export function* sourceEvent(url: string, title: string | null, { cited }: AnswerState): Generator<StreamEvent> {
  if (cited.has(url) || !/^https?:\/\//i.test(url)) return;
  cited.add(url);
  yield { type: "source", url, title: title || url };
}

export function* passageEvent(
  id: string,
  { quote, excerpt }: { quote: string | null; excerpt: string | null },
  { cited, foundPassages }: AnswerState,
): Generator<StreamEvent> {
  const passage = foundPassages.get(id);
  if (!passage) return;
  const { title, page } = passage;
  const key = JSON.stringify([title, page]);
  if (cited.has(key)) return;
  cited.add(key);
  yield { type: "passage", title, page, quote: quote && shorten(quote.trim()), excerpt: excerpt && shorten(excerpt.trim()) };
}

function shorten(text: string): string {
  return text.length > MAX_QUOTE_CHARS ? `${text.slice(0, MAX_QUOTE_CHARS - 1).trimEnd()}…` : text;
}
