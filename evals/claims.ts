import { isPublicUrl } from "./links.js";
import type { Claim } from "./types.js";

const LINK = /\[((?:\[\d+\]|[^[\]])*)\]\((https?:\/\/[^\s)]+)\)/g;
export const THIS_PAGE = "[THIS PAGE]";
const OTHER_PAGE = "[other page]";

/** The sentences that carry a link, once per page they link to. The source list of an ADR makes no claims. */
export function findClaims(answer: string): Claim[] {
  const body = (answer.split(/\n## Sources\b/)[0] ?? "").replace(/<a\b[^>]*?href="([^"]+)"[^>]*>(.*?)<\/a>/gis, "[$2]($1)");
  const claims: Claim[] = [];
  for (const line of body.split("\n")) {
    const sentences = splitSentences(line);
    sentences.forEach((sentence, i) => {
      const urls = new Set([...sentence.matchAll(LINK)].map((match) => match[2] ?? "").filter(isPublicUrl));
      for (const url of urls) {
        claims.push({ url, text: markPage(sentence, url), before: sentences.slice(0, i).map((s) => markPage(s, null)).join(" ") });
      }
    });
  }
  return claims;
}

/** Keeps the words of a link and says where it stood, so the judge sees which part of a sentence it backs. */
function markPage(text: string, url: string | null): string {
  const marked = text.replace(LINK, (_, label: string, target: string) => {
    const words = /^\[?\d+\]?$/.test(label) ? "" : `${label} `;
    if (url === null) return words.trim();
    return `${words}${target === url ? THIS_PAGE : OTHER_PAGE}`;
  });
  return marked.replace(/[ \t]{2,}/g, " ").trim();
}

function splitSentences(line: string): string[] {
  return line.split(/(?<=[.!?]["”*_)]*)\s+(?=["“*_[(]*[A-Z])|(?<=\]\([^)]*\)[.!?])\s+/).filter((sentence) => sentence.trim());
}
