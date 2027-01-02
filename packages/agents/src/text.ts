export function toOneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function shorten(text: string, maxChars: number): string {
  return text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
}
