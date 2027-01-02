import { ADR_FILE_NAME } from "./constants";

/** From the ADR's title: "# Background jobs" becomes "adr-background-jobs.md". */
export function toFileName(markdown: string): string {
  const title = /^# (.+)$/m.exec(markdown)?.[1] ?? "";
  const slug = title
    .toLowerCase()
    // The accents become characters of their own and are dropped; the dotless i has none.
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ı", "i")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-|-$/g, "");
  return `${[ADR_FILE_NAME, slug].filter(Boolean).join("-")}.md`;
}

export function downloadMarkdown(fileName: string, markdown: string): void {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
