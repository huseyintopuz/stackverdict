/** Code comes first, so that a link inside it is left alone. */
const CODE_OR_LINK = /```[\s\S]*?(?:```|$)|`[^`\n]*`|<a\s+href="(https?:\/\/[^"\s<>]+)"[^<>]*>([^<>]*)<\/a>/g;

/** The model sometimes writes links as HTML, which is never rendered. Turns them into Markdown links. */
export function htmlLinksToMarkdown(text: string): string {
  return text.replace(CODE_OR_LINK, (match: string, url?: string, label?: string) =>
    url ? `[${label?.replace(/[\\[\]]/g, "\\$&") || url}](<${url}>)` : match,
  );
}
