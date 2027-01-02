import assert from "node:assert/strict";
import { test } from "node:test";
import type { LLMProvider } from "@stackverdict/llm";
import { judgeAnswer } from "../judge.js";
import { isQuoted, toReadable } from "../quote.js";
import { Question } from "../types.js";

const question = Question.parse({
  id: "q", category: "c", question: "Vite or Next.js?", verified: true,
  must_cover: ["CRA is deprecated", "Env prefix changes"], red_flags: ["CRA is recommended"],
});
const answer = "**CRA is [deprecated](https://react.dev/x)** by the React team [[1]](https://react.dev/x).\n\nPick Vite.";

const reply = (text: string): LLMProvider => ({
  name: "scripted",
  async *streamChat() {
    yield { type: "text", delta: text };
    yield { type: "done", usage: { inputTokens: 1, outputTokens: 1, webSearches: 0 }, model: "m", latencyMs: 1, stopReason: "end_turn" };
  },
});
const verdict = (points: unknown, red_flags: unknown = [{ quote: "", asserted: false }]) =>
  judgeAnswer(reply("```json\n" + JSON.stringify({ points, red_flags }) + "\n```"), question, answer);

test("a quote is found despite Markdown, links and case, but not when words were changed", () => {
  assert.ok(isQuoted("CRA is deprecated by the React team.", answer));
  assert.ok(isQuoted("cra is deprecated ... Pick Vite", answer));
  assert.ok(!isQuoted("Pick Vite ... CRA is deprecated", answer));
  assert.ok(!isQuoted("CRA was deprecated by the React team", answer));
  assert.ok(isQuoted("Socket.io | needs a Node server", "| Topic | Socket.io |\n|---|---|\n| Server | needs a Node server |"));
  assert.ok(!isQuoted("Vite", answer));
  assert.ok(!isQuoted("", answer));
});

test("the judge reads the answer without link targets", () => {
  assert.equal(toReadable(answer), "**CRA is deprecated** by the React team.\n\nPick Vite.");
  assert.equal(toReadable('See <a href="https://a.dev">docs</a> for `Array<string>`.'), "See docs for `Array<string>`.");
});

test("a yes counts only with a real quote", async () => {
  const { points, redFlags } = await verdict(
    [{ quote: "CRA is deprecated by the React team", covered: true }, { quote: "REACT_APP_ becomes VITE_", covered: true }],
    [{ quote: "CRA is the recommended way", asserted: true }],
  );
  assert.deepEqual(points.map(({ yes, unproven }) => [yes, unproven]), [[true, false], [false, true]]);
  assert.deepEqual(redFlags.map(({ yes, unproven }) => [yes, unproven]), [[false, true]]);
});

test("a reply that is not usable gives an error, not a low grade", async () => {
  assert.match((await verdict([{ quote: null, covered: false }])).error ?? "", /skipped or added/);
  assert.match((await judgeAnswer(reply("Looks good!"), question, answer)).error ?? "", /expected JSON/);
});
