import type { Claim } from "./types.js";

const BLOCK_CHARS = 500;
/** The start says what the page is, and holds the looked-up facts of npm and GitHub pages. */
const HEAD_BLOCKS = 3;

/** The parts of a long page where its claims are most likely answered, in page order. Each claim gets its turn. */
export function excerpt(page: string, claims: Pick<Claim, "text" | "before">[], maxChars: number): string {
  if (page.length <= maxChars) return page;
  const blocks = toBlocks(page);
  const head = blocks.slice(0, HEAD_BLOCKS).map((_, i) => i);
  const rankings = claims.map((claim) => rankBlocks(blocks, claim));
  const inTurn = blocks.flatMap((_, place) => rankings.map((ranking) => ranking[place] ?? 0));
  const ranked = new Set([...head, ...inTurn]);

  const kept: number[] = [];
  let length = 0;
  for (const i of ranked) {
    const size = (blocks[i]?.length ?? 0) + 1;
    if (length + size > maxChars) break;
    kept.push(i);
    length += size;
  }
  return kept.sort((a, b) => a - b).map((i, n) => `${n > 0 && kept[n - 1] !== i - 1 ? "[…]\n" : ""}${blocks[i]}`).join("\n");
}

/** A claim often says "it", so the words before it count too, but less than its own. */
function rankBlocks(blocks: string[], { text, before }: Pick<Claim, "text" | "before">): number[] {
  const own = wordsOf(text);
  const wanted = [...new Set([...own, ...wordsOf(before)])];
  // A section is often named only in its heading, so a block is read together with the one above it.
  const blockWords = blocks.map((block, i) => wordsOf(`${blocks[i - 1] ?? ""}\n${block}`));
  const scores = blocks.map(() => 0);
  for (const word of wanted) {
    const found = blockWords.flatMap((words, i) => (words.has(word) ? [i] : []));
    // A word that is on every part of the page says nothing about where to look.
    const weight = Math.log(1 + blocks.length / (1 + found.length)) * (own.has(word) ? 1 : 0.3);
    for (const i of found) scores[i] = (scores[i] ?? 0) + weight;
  }
  return blocks.map((_, i) => i).sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0) || a - b);
}

function toBlocks(page: string): string[] {
  const blocks: string[] = [];
  for (const line of page.split("\n").flatMap((l) => l.match(new RegExp(`.{1,${BLOCK_CHARS}}(?:\\s|$)|.{${BLOCK_CHARS}}`, "g")) ?? [])) {
    const last = blocks.at(-1);
    if (last !== undefined && last.length + line.length < BLOCK_CHARS) blocks[blocks.length - 1] = `${last}\n${line.trim()}`;
    else blocks.push(line.trim());
  }
  return blocks;
}

function wordsOf(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.@/-]{2,}/gu)?.map((word) => word.replace(/[./-]+$/, "")) ?? []);
}
