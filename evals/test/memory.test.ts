import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { LLMProvider, StreamChatInput } from "@stackverdict/llm";
import { parse } from "yaml";
import { z } from "zod";
import { repeatSaving, runScenario, Scenario } from "../memory.js";

const scenario = Scenario.parse({
  id: "m",
  category: "c",
  say: ["We use MySQL 8", "We moved to PostgreSQL 17"],
  question: "Which search?",
  expected: { any_of: ["PostgreSQL 17"] },
  saved: ["MySQL 8", "PostgreSQL 17"],
  not_saved: ["MySQL"],
});

/** Answers with its system prompt. Asked for facts, it saves each statement and replaces fact 1 if there is one. */
function createScripted(): { llm: LLMProvider; inputs: StreamChatInput[] } {
  const inputs: StreamChatInput[] = [];
  const llm: LLMProvider = {
    name: "scripted",
    async *streamChat(input) {
      const content = input.messages.at(-1)?.content ?? "";
      const said = /<message>\n(.*)\n<\/message>/s.exec(content)?.[1];
      if (said === undefined) {
        inputs.push(input);
        yield { type: "text", delta: input.system ?? "" };
        return;
      }
      const facts = said.startsWith("We") ? [{ quote: said, replaces: content.includes("1. ") ? 1 : null }] : [];
      yield { type: "text", delta: JSON.stringify({ facts }) };
    },
  };
  return { llm, inputs };
}

test("the memory dataset is valid and each expectation can be met from what is said", async () => {
  const scenarios = z.array(Scenario).parse(parse(await readFile(new URL("../dataset.memory.v0.yaml", import.meta.url), "utf8")));
  assert.equal(new Set(scenarios.map(({ id }) => id)).size, 9);
  for (const { say, saved } of scenarios) for (const text of saved) assert.ok(say.some((message) => message.includes(text)), text);
});

test("facts go from one conversation to the next, and nothing else does", async () => {
  const { llm, inputs } = createScripted();
  const { turns, usedFact, missing, unwanted } = await runScenario(llm, scenario, [], true);
  assert.deepEqual(turns.map(({ facts }) => facts), [["We use MySQL 8"], ["We moved to PostgreSQL 17"], ["We moved to PostgreSQL 17"]]);
  assert.ok(inputs.every(({ messages }) => messages.length === 1));
  assert.deepEqual([usedFact, missing, unwanted], [true, [], []]);
});

test("without memory only the question is asked", async () => {
  const { llm, inputs } = createScripted();
  const { usedFact } = await runScenario(llm, scenario, [], false);
  assert.deepEqual(inputs.map(({ messages, tools }) => [messages[0]?.content, tools?.length]), [["Which search?", 0]]);
  assert.equal(usedFact, false);
});

test("repeated saving counts only tries that are right", async () => {
  const { llm } = createScripted();
  assert.equal((await repeatSaving(llm, scenario, "We moved to PostgreSQL 17", 2)).right, 2);
  assert.equal((await repeatSaving(llm, { ...scenario, not_saved: ["moved"] }, "We moved to PostgreSQL 17", 2)).right, 0);
  assert.equal((await repeatSaving(llm, scenario, "Now on PostgreSQL 17", 2)).right, 0);
});
