import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AnthropicProvider } from "../src/anthropic.js";
import { MAX_QUOTE_CHARS } from "../src/constants.js";
import type { Passage, StreamEvent } from "../src/types.js";
import { startFakeAnthropic, type FakeAnthropic, type FakeReply } from "./fake-anthropic.js";

let fake: FakeAnthropic | undefined;
afterEach(() => {
  fake?.close();
  delete process.env.ANTHROPIC_BASE_URL;
});

async function ask(passages: Passage[], answer: FakeReply["blocks"][number]): Promise<StreamEvent[]> {
  fake = await startFakeAnthropic([
    { stopReason: "tool_use", blocks: [{ toolId: "a", toolName: "search", input: {} }] },
    { stopReason: "end_turn", blocks: [answer] },
  ]);
  process.env.ANTHROPIC_BASE_URL = fake.url;
  const tools = [{ name: "search", description: "", inputSchema: { type: "object" as const }, run: async () => passages }];
  const events: StreamEvent[] = [];
  const provider = new AnthropicProvider({ apiKey: "test", model: "fake" });
  for await (const event of provider.streamChat({ messages: [{ role: "user", content: "hi" }], tools })) events.push(event);
  return events;
}

const sentResult = (): unknown => {
  const messages = fake?.requests[1]?.messages as { content: { content: unknown }[] }[];
  return messages.at(-1)?.content[0]?.content;
};

test("passages are sent as citable search results that name their page", async () => {
  await ask([{ id: "c1", title: "policy.pdf", page: 4, pieces: ["One.", "Two."] }], { text: "Done." });
  assert.deepEqual(sentResult(), [
    {
      type: "search_result",
      source: "c1",
      title: "policy.pdf, page 4",
      content: [{ type: "text", text: "One." }, { type: "text", text: "Two." }],
      citations: { enabled: true },
    },
  ]);
});

test("each cited page is listed once; an unknown passage is not", async () => {
  const passage = (id: string, page: number): Passage => ({ id, title: "policy.pdf", page, pieces: ["x"] });
  const events = await ask([passage("c1", 4), passage("c2", 4), passage("c3", 5)], {
    text: "Refunds take 30 days.",
    citePassages: [
      { id: "c1", quote: "30 days" },
      { id: "c2", quote: "same page" },
      { id: "c3", quote: "y".repeat(MAX_QUOTE_CHARS + 50) },
      { id: "made-up", quote: "z" },
    ],
  });
  const cited = events.flatMap((e) => (e.type === "passage" ? [e] : []));
  assert.deepEqual(cited.map((e) => e.page), [4, 5]);
  assert.equal(cited[0]?.quote, "30 days");
  assert.equal(cited[1]?.quote?.length, MAX_QUOTE_CHARS);
});

test("no matches are told to the model in words", async () => {
  await ask([], { text: "Not in your documents." });
  assert.equal(sentResult(), "Nothing found.");
});

test("pages named only in the text are listed too, if a search returned them", async () => {
  const passage = (title: string, page: number | null): Passage => ({ id: `${title}${page}`, title, page, pieces: ["x"] });
  const found = [passage("a.pdf", 1), passage("a.pdf", 6), passage("a.pdf", 12), passage("b (1).pdf", 3), passage("notes.txt", null)];
  const text = "Kept 14 days (a.pdf, page 6). Hold: `b (1).pdf`, sayfa 3. See notes.txt. Also a.pdf, page 99, and a.pdf, page 123.";
  const events = await ask(found, { text, citePassages: [{ id: "a.pdf6", quote: "14 days" }] });
  assert.deepEqual(
    events.flatMap((e) => (e.type === "passage" ? [[e.title, e.page, e.quote]] : [])),
    [["a.pdf", 6, "14 days"], ["b (1).pdf", 3, null], ["notes.txt", null, null]],
  );
});

test("a page named without its file counts only when one document was found", async () => {
  const listed = async (titles: string[]): Promise<(number | null)[]> => {
    const found = titles.flatMap((title) => [1, 6, 7].map((page) => ({ id: `${title}${page}`, title, page, pieces: ["x"] })));
    const events = await ask(found, { text: "The handbook (page 6) says 14 days, sayfa 7'de de yazıyor. Not page 12 or homepage 1." });
    fake?.close();
    return events.flatMap((e) => (e.type === "passage" ? [e.page] : []));
  };
  assert.deepEqual(await listed(["a.pdf"]), [6, 7]);
  assert.deepEqual(await listed(["a.pdf", "b.pdf"]), []);
});

test("a page named without a citation comes with an excerpt, a cited one with its quote only", async () => {
  const found = [
    { id: "c1", title: "a.pdf", page: 4, pieces: ["Ask support. ", "Refunds take 30 days.\n"] },
    { id: "c2", title: "a.pdf", page: 5, pieces: ["Backups are kept 14 days."] },
  ];
  const text = "Refunds take 30 days (a.pdf, page 4).\nBackups: 14 days (a.pdf, page 5).";
  const events = await ask(found, { text, citePassages: [{ id: "c2", quote: "kept 14 days" }] });
  assert.deepEqual(
    events.flatMap((e) => (e.type === "passage" ? [[e.page, e.quote, e.excerpt]] : [])),
    [[5, "kept 14 days", null], [4, null, "Refunds take 30 days."]],
  );
});
