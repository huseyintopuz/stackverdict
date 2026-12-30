import { CHUNK_CHARS, CHUNK_OVERLAP_CHARS } from "./constants.js";
import type { DocumentChunk, DocumentPage } from "./types.js";

/** Best place to cut first: end of a paragraph, line, sentence, then word. */
const SEPARATORS = ["\n\n", "\n", ". ", " "];

/** Splits pages into overlapping chunks. A chunk never spans two pages, so its page is exact. */
export function chunkPages(pages: DocumentPage[]): DocumentChunk[] {
  return pages
    .flatMap(({ page, text }) => splitText(text).map((content) => ({ page, content })))
    .map((chunk, ordinal) => ({ ordinal, ...chunk }));
}

function splitText(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = findEnd(text, start);
    const part = text.slice(start, end).trim();
    if (part) parts.push(part);
    if (end === text.length) break;
    // Always moves forward: `findEnd` cuts in the second half, far beyond the overlap.
    start = wordStart(text, end - CHUNK_OVERLAP_CHARS, end);
  }
  return parts;
}

function findEnd(text: string, start: number): number {
  const limit = start + CHUNK_CHARS;
  if (limit >= text.length) return text.length;
  const window = text.slice(start, limit);
  for (const separator of SEPARATORS) {
    const at = window.lastIndexOf(separator);
    if (at >= CHUNK_CHARS / 2) return start + at + separator.length;
  }
  return limit;
}

/** Start of the first whole word at or after `from`; `from` itself when there is none before `end`. */
function wordStart(text: string, from: number, end: number): number {
  const space = text.slice(from, end).search(/\s\S/);
  return space === -1 ? from : from + space + 1;
}
