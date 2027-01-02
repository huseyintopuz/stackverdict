import assert from "node:assert/strict";
import { test } from "node:test";
import type { LLMProvider } from "@stackverdict/llm";
import { findClaims } from "../claims.js";
import { excerpt } from "../excerpt.js";
import { htmlToText } from "../html-text.js";
import { createPageReader } from "../pages.js";
import { checkPage } from "../source-check.js";

test("claims are the linked sentences, with the place of each link", () => {
  const claims = findClaims(
    'Vite is fast. It is MIT [[1]](https://a.dev/x) and [maintained](https://b.dev/y).\n\n- See <a href="https://c.dev">the docs</a>.\n- [Local](http://localhost:3000) too.\n\n## Sources\n1. [A](https://a.dev/x)',
  );
  assert.deepEqual(claims, [
    { url: "https://a.dev/x", before: "Vite is fast.", text: "It is MIT [THIS PAGE] and maintained [other page]." },
    { url: "https://b.dev/y", before: "Vite is fast.", text: "It is MIT [other page] and maintained [THIS PAGE]." },
    { url: "https://c.dev", before: "", text: "- See the docs [THIS PAGE]." },
  ]);
});

test("a page becomes plain text without scripts", () => {
  assert.equal(htmlToText("<h1>A &amp; B</h1><script>if (a < b) x()</script><p>It&#39;s <b>free</b></p>"), "A & B\nIt's free");
  assert.equal(htmlToText("&#99999999999; &unknown;"), "&#99999999999; &unknown;");
});

test("an excerpt keeps the start and the part the claim is about", () => {
  const filler = Array.from({ length: 80 }, (_, i) => `Paragraph ${i} talks about the weather in general. ${"Rain and wind. ".repeat(10)}`);
  const page = ["Title of the page", ...filler.slice(0, 60), "The taksit limit is twelve instalments.", ...filler.slice(60)].join("\n");
  const text = excerpt(page, [{ before: "", text: "It offers twelve instalments" }], 3000);
  assert.ok(text.length < 3200 && text.startsWith("Title") && text.includes("taksit limit") && text.includes("[…]"));
});

test("redirects to private hosts are not followed", async () => {
  const asked: string[] = [];
  const read = createPageReader([], async (input) => {
    asked.push(String(input));
    return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } });
  });
  assert.equal(await read("https://a.dev/x"), null);
  assert.deepEqual(asked, ["https://a.dev/x"]);
});

test("a verdict needs a quote that is on the page", async () => {
  const claims = findClaims("It is free [[1]](https://a.dev). It is fast [[1]](https://a.dev).");
  const checks = [{ quote: "free for every use", verdict: "supports" }, { quote: "the fastest of them all", verdict: "supports" }];
  const reply = (body: unknown): LLMProvider => ({
    name: "scripted",
    async *streamChat() {
      yield { type: "text", delta: JSON.stringify(body) };
    },
  });
  const page = "The library is free for every use.";
  const result = await checkPage(reply({ checks }), "https://a.dev", page, claims);
  assert.deepEqual(result.checks.map(({ verdict, unproven }) => [verdict, unproven]), [["supports", false], ["silent", true]]);
  assert.ok((await checkPage(reply({ checks: [] }), "https://a.dev", page, claims)).error);
});

test("a linked sentence ends at its full stop, also before a lowercase name", () => {
  const texts = findClaims("It has one [[1]](https://a.dev). react-big-calendar has none [[2]](https://b.dev).").map(({ text }) => text);
  assert.deepEqual(texts, ["It has one [THIS PAGE].", "react-big-calendar has none [THIS PAGE]."]);
});

test("a login wall is not a page, and npm pages come from the lookup and the README", async () => {
  const html = (body: string): Response => new Response(body, { headers: { "content-type": "text/html" } });
  assert.equal(await createPageReader([], async () => html("<p>JavaScript is disabled. Log in.</p>"))("https://x.com/a"), null);
  const asked: string[] = [];
  const npm = { name: "npm_package", description: "", inputSchema: { type: "object" as const }, run: async () => '{"license":"MIT"}' };
  const read = createPageReader([npm], async (input) => {
    asked.push(String(input));
    return html(`Readme. ${"words ".repeat(100)}`);
  });
  assert.match((await read("https://www.npmjs.com/package/@a/b")) ?? "", /^\{"license":"MIT"\}\nReadme/);
  assert.deepEqual(asked, ["https://unpkg.com/@a/b/README.md"]);
});
