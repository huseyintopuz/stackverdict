import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MessageMarkdown } from "../app/message-markdown";

const render = (text: string): string => renderToStaticMarkup(<MessageMarkdown text={text} />);

test("source links are clickable and open in a new tab", () => {
  const html = render("[npm](https://www.npmjs.com/package/zustand)");
  assert.match(html, /<a href="https:\/\/www\.npmjs\.com\/package\/zustand" target="_blank" rel="noopener noreferrer nofollow"/);
});

test("lists and tables are rendered", () => {
  assert.match(render("- one\n- two"), /<li>one<\/li>/);
  assert.match(render("| a | b |\n|---|---|\n| 1 | 2 |"), /<td>1<\/td>/);
});

test("script links, raw HTML and images do not reach the page", () => {
  assert.doesNotMatch(render("[x](javascript:alert(1))"), /javascript:|<a /);
  assert.doesNotMatch(render('<img src="https://evil.example/a.png" onerror="alert(1)">'), /<img/);
  assert.doesNotMatch(render("![x](https://evil.example/a.png?q=secret)"), /<img|evil\.example/);
});

test("a half-streamed link does not break rendering", () => {
  assert.match(render("See [npm](https://www.npm"), /See/);
});
