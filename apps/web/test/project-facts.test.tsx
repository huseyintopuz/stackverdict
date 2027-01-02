import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { applyStreamEvent } from "../app/apply-stream-event";
import { ChatMessage } from "../app/chat-message";
import { FACTS_STORAGE_KEY, MAX_FACTS } from "../app/constants";
import { ProjectFactList } from "../app/project-fact-list";
import { addFact, readFacts, updateFacts } from "../app/project-facts";
import { parseStreamEvent, type FactEvent } from "../app/stream-event";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  value: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) },
});
beforeEach(() => store.clear());

const event = (text: string, replacesId: string | null = null): FactEvent => ({ type: "fact", id: crypto.randomUUID(), text, replacesId });

test("facts survive a reload, and a new one replaces the outdated one", () => {
  const mysql = event("We use MySQL");
  updateFacts((facts) => addFact(facts, mysql));
  updateFacts((facts) => addFact(facts, event("two people")));
  updateFacts((facts) => addFact(facts, event("We use PostgreSQL", mysql.id)));
  assert.deepEqual(readFacts().map(({ text }) => text), ["two people", "We use PostgreSQL"]);
});

test("never more facts than the API accepts, and no duplicates", () => {
  for (let i = 0; i < MAX_FACTS + 3; i++) updateFacts((facts) => addFact(facts, event(`fact ${i}`)));
  updateFacts((facts) => addFact(facts, event("fact 1")));
  assert.equal(readFacts().length, MAX_FACTS);
});

test("unreadable stored data counts as no facts", () => {
  for (const broken of ["{", "{}", '[{"id":"x","text":"y"}]']) {
    store.set(FACTS_STORAGE_KEY, broken);
    assert.deepEqual(readFacts(), []);
  }
});

test("the answer says what was saved", () => {
  const parsed = parseStreamEvent(JSON.stringify(event("two <b>people</b>")));
  assert.ok(parsed?.type === "fact");
  const message = applyStreamEvent({ role: "assistant", content: "Answer" }, parsed);
  const html = renderToStaticMarkup(<ChatMessage message={message} isStreaming={false} />);
  assert.match(html, /Saved to your project: “two &lt;b&gt;people/);
});

test("the list can be added to while empty, but not when it is full", () => {
  const render = (count: number): string => {
    const facts = Array.from({ length: count }, (_, i) => ({ id: `${i}`, text: `fact ${i}` }));
    return renderToStaticMarkup(<ProjectFactList facts={facts} onAdd={() => {}} onRemove={() => {}} />);
  };
  assert.match(render(0), /<form/);
  assert.doesNotMatch(render(MAX_FACTS), /<form/);
});
