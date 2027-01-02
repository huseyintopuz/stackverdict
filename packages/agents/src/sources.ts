import { MAX_SOURCE_TITLE_CHARS } from "./constants.js";
import { shorten, toOneLine } from "./text.js";
import type { Source } from "./types.js";

/** A Markdown link or image, a list of source numbers like [S1, S2], or a bare URL. */
const REFERENCE =
  /(?<space> ?)(?:!?\[(?<label>[^[\]]*)\]\((?<target>[^)\s]*)[^)]*\)|\[(?<ids>S\d+(?:\s*[,;]\s*S\d+)*)\]|<?(?<url>(?:https?:\/\/|www\.)[^\s<>()[\]"'`|]*[^\s<>()[\]"'`|.,;:!?*_])>?)/g;

interface ReferenceGroups {
  space: string;
  label?: string;
  target?: string;
  ids?: string;
  url?: string;
}

/** Numbers the sources that the findings use, in the order they appear. */
export class SourceList {
  readonly sources: Source[] = [];
  /** Title by URL of every page that was returned, used or not. */
  private readonly found = new Map<string, string>();

  addFound(url: string, title: string): void {
    const key = toKey(url);
    if (/^https?:\/\//i.test(url) && !this.found.has(key)) this.found.set(key, title);
  }

  /** Returns the source's marker, e.g. "[S1]". */
  use(source: Source): string {
    const index = this.sources.findIndex((known) => toId(known) === toId(source));
    return `[S${index === -1 ? this.sources.push(source) : index + 1}]`;
  }

  /** Turns the URLs of returned pages into markers and removes every other URL. */
  mark(text: string): string {
    return replaceReferences(text, ({ space, label, target, ids, url = target }) => {
      if (ids) return `${space}[${ids}]`;
      const title = url === undefined ? undefined : this.found.get(toKey(url));
      const marker = url !== undefined && title !== undefined ? this.use({ url, title }) : "";
      return joinParts(space, label, marker);
    });
  }
}

/** Turns markers into links while the document is written, and remembers what was cited. */
export class CitationWriter {
  /** Index into `sources` of each cited source; its position is the number the reader sees. */
  private readonly cited: number[] = [];

  constructor(private readonly sources: Source[]) {}

  /** Needs whole lines: a marker or link must not be cut in two. */
  link(line: string): string {
    return replaceReferences(line, ({ space, label, ids }) =>
      joinParts(space, label, (ids?.match(/\d+/g) ?? []).map((id) => this.cite(Number(id) - 1)).join("")),
    );
  }

  list(): string {
    if (!this.cited.length) return "No sources were found, so nothing above has been checked.";
    return this.cited
      .flatMap((index) => this.sources[index] ?? [])
      .map(({ url, title }, i) => `${i + 1}. ${url === null ? formatTitle(title) : `[${formatTitle(title)}](${url})`}`)
      .join("\n");
  }

  get count(): number {
    return this.cited.length;
  }

  private cite(index: number): string {
    const source = this.sources[index];
    if (!source) return "";
    if (!this.cited.includes(index)) this.cited.push(index);
    const number = this.cited.indexOf(index) + 1;
    return source.url === null ? `[${number}]` : `[[${number}]](${source.url})`;
  }
}

/** The "source" fields of a tool's JSON result: our tools set them, so text from outside cannot add a link. */
export function findSourceUrls(result: string): string[] {
  try {
    return collectSources(JSON.parse(result));
  } catch {
    return [];
  }
}

function collectSources(value: unknown): string[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) =>
    key === "source" && typeof item === "string" ? [item] : collectSources(item),
  );
}

function replaceReferences(text: string, replace: (groups: ReferenceGroups) => string): string {
  return text.replace(REFERENCE, (...args) => replace(args.at(-1) as ReferenceGroups)).replace(/ ?\(\s*\)/g, "");
}

/** Without a label or marker nothing is left, not even the space in front. */
function joinParts(space: string, label: string | undefined, marker: string): string {
  const parts = [label?.trim(), marker].filter(Boolean);
  return parts.length ? space + parts.join(" ") : "";
}

function formatTitle(text: string): string {
  // Some pages leave tags or comments in their title.
  const title = shorten(toOneLine(text.replace(/<[^>]*>/g, "")), MAX_SOURCE_TITLE_CHARS);
  return title.replace(/[\\[\]<>]/g, "\\$&");
}

/** A page on the web is its URL, a page of a document its title. */
function toId({ url, title }: Source): string {
  return url === null ? `document:${title}` : toKey(url);
}

function toKey(url: string): string {
  return url.replace(/\/$/, "");
}
