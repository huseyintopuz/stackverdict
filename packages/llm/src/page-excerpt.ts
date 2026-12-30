import type { Passage } from "./types.js";

/** Numbers survive translation and rewording, so they say more than a shared word. */
const NUMBER_WEIGHT = 3;
/** One shared word is chance: below this nothing is shown rather than an unrelated sentence. */
const MIN_SCORE = 2;
/** Words are compared by their first letters, so "refund" also matches "refunds". */
const STEM_CHARS = 5;

/**
 * The sentence of a page that shares the most numbers and words with `claims`. The first claim that
 * matches anything decides, so put the most specific text first. This is our pick, not the model's.
 */
export function pickExcerpt(claims: string[], passages: Passage[]): string | null {
  const pieces = passages.flatMap((passage) => passage.pieces);
  for (const claim of claims) {
    const wanted = termsOf(passages.reduce(withoutReference, claim));
    const scored = pieces.map((piece) => ({ piece, score: scoreOf(piece, wanted) }));
    const best = scored.reduce((a, b) => (b.score > a.score ? b : a), { piece: "", score: 0 });
    if (best.score >= MIN_SCORE) return best.piece;
  }
  return null;
}

/** "policy.pdf, page 4" says where the fact is, so its words and number must not count as a match. */
function withoutReference(text: string, { title, page }: Passage): string {
  const rest = text.replaceAll(title, " ");
  return page === null ? rest : rest.replace(new RegExp(`(?:page|sayfa)\\s+${page}(?!\\d)`, "giu"), " ");
}

function scoreOf(piece: string, wanted: Set<string>): number {
  const shared = [...termsOf(piece)].filter((term) => wanted.has(term));
  return shared.reduce((sum, term) => sum + (/^\d/.test(term) ? NUMBER_WEIGHT : 1), 0);
}

/** "4,000" and "4.000" are the same number in two languages, so separators are dropped. */
function termsOf(text: string): Set<string> {
  const numbers = (text.match(/\d+(?:[.,:]\d+)*/g) ?? []).map((number) => number.replace(/\D/g, ""));
  const words = (text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map((word) => word.slice(0, STEM_CHARS));
  return new Set([...numbers, ...words]);
}
