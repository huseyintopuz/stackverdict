import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { htmlLinksToMarkdown } from "./html-links";
import { MarkdownLink } from "./markdown-link";

interface MessageMarkdownProps {
  text: string;
}

/**
 * Renders an answer. Raw HTML is never rendered and unsafe link schemes are dropped (the
 * library's defaults). Images are blocked too: loading one would contact a server the model chose.
 */
export function MessageMarkdown({ text }: MessageMarkdownProps) {
  return (
    <div className={MARKDOWN_CLASSES}>
      <Markdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={{ a: MarkdownLink }}>
        {htmlLinksToMarkdown(text)}
      </Markdown>
    </div>
  );
}

const MARKDOWN_CLASSES = [
  "space-y-3 break-words",
  "[&_:is(h1,h2,h3,h4)]:font-semibold [&_h1]:text-xl [&_h2]:text-lg",
  "[&_ul]:list-disc [&_ol]:list-decimal [&_:is(ul,ol)]:pl-5 [&_li]:my-1",
  "[&_code]:font-mono [&_code]:text-[.9em]",
  "[&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:border [&_pre]:border-border [&_pre]:p-3",
  "[&_table]:block [&_table]:overflow-x-auto [&_:is(th,td)]:border [&_:is(th,td)]:border-border",
  "[&_:is(th,td)]:px-2 [&_:is(th,td)]:py-1 [&_th]:text-left",
  "[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted",
].join(" ");
