/** Shorter quotes prove nothing: they are in almost any answer. Only letters and digits count. */
const MIN_QUOTE_CHARS = 12;

/** True when the quote really is in the answer. Markdown, links, case and punctuation do not matter; "…" and "|" skip text. */
export function isQuoted(quote: string, answer: string, minChars = MIN_QUOTE_CHARS): boolean {
  const text = toPlain(answer);
  const parts = quote.split(/…|\.{3}|\|/).map(toPlain).filter(Boolean);
  if (parts.join("").length < minChars) return false;
  let from = 0;
  return parts.every((part) => {
    const at = text.indexOf(part, from);
    from = at + part.length;
    return at !== -1;
  });
}

/** The answer as a reader sees it: without source numbers, link targets and HTML links. */
export function toReadable(text: string): string {
  return text
    .replace(/ ?\[\[\d+\]\]\([^)]*\)/g, "")
    .replace(/\[([^[\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<\/?a\b[^>]*>/gi, "");
}

/** Only letters and digits. */
function toPlain(text: string): string {
  return toReadable(text).toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}
