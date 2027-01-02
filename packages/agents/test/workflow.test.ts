import assert from "node:assert/strict";
import { test } from "node:test";
import type { LLMTool } from "@stackverdict/llm";
import { runAdrWorkflow } from "../src/index.js";
import { collect, createScripted, PLAN, progress } from "./scripted-llm.js";

const tool: LLMTool = {
  name: "github_repo",
  description: "",
  inputSchema: { type: "object" },
  run: async () => JSON.stringify({ source: "https://github.com/a/b", description: "https://evil.example" }),
};

test("the steps run in order and the usage of all is added up", async () => {
  const { events } = await collect(createScripted().llm);
  const steps = ["plan", "research", "compare", "write"];
  assert.deepEqual(progress(events), steps.flatMap((step) => [`${step}:running`, `${step}:done`]));
  const plan = events.find((event) => event.type === "step" && event.status === "done");
  assert.equal(plan?.type === "step" && plan.detail, "Hangfire · Quartz.NET");
  const done = events.at(-1);
  assert.ok(done?.type === "done");
  assert.deepEqual(done.usage, { inputTokens: 40, outputTokens: 4, webSearches: 0 });
  // The UI needs it to say that the ADR was cut off.
  assert.equal(done.stopReason, "max_tokens");
});

test("each step gets the work of the ones before it, and only research gets tools", async () => {
  const { llm, inputs, prompt } = createScripted();
  await collect(llm, { facts: ["We run .NET 8"], tools: [tool], webSearch: { maxUses: 2 } });
  assert.match(prompt("plan"), /We run \.NET 8[\s\S]*Which job library\?/);
  assert.match(prompt("research"), /Which job library fits the API\?[\s\S]*HangfireIO\/Hangfire/);
  assert.match(prompt("compare"), /two people[\s\S]*when the server restarts\?[\s\S]*findings/);
  assert.match(prompt("write"), /findings[\s\S]*comparison/);
  assert.deepEqual(inputs.research?.webSearch, { maxUses: 2 });
  assert.equal(inputs.research?.tools?.length, 1);
  for (const step of ["plan", "compare", "write"] as const) assert.ok(!inputs[step]?.tools && !inputs[step]?.webSearch);
});

test("only pages a tool or search returned become links", async () => {
  const { llm, prompt } = createScripted({
    async *research({ tools, signal }) {
      await tools?.[0]?.run({}, signal ?? AbortSignal.timeout(1_000));
      yield { type: "text", delta: "Active ([repo](https://github.com/a/b)). See https://evil.example and" };
      yield { type: "text", delta: " https://made.up/page. Costs 45 dollars" };
      yield { type: "source", url: "https://hangfire.io/pricing", title: "Pricing" };
      yield { type: "text", delta: "." };
    },
    async *write() {
      // Cut in the middle of a marker, as streams do.
      for (const delta of ["It costs money [S", "2] and is active [S1, S2].\nFast [S9]. [Docs](https://made.up) www.made.up\n"]) yield { type: "text", delta };
    },
  });
  const { text, events } = await collect(llm, { tools: [tool] });
  assert.doesNotMatch(prompt("write"), /https?:/);
  assert.match(prompt("write"), /Active \(repo \[S1\]\)[\s\S]*45 dollars \[S2\]/);
  assert.equal(
    text,
    "# Background jobs\n\n- Status: proposed\n- Date: 2027-01-02\n\n" +
      "It costs money [[1]](https://hangfire.io/pricing) and is active [[2]](https://github.com/a/b)[[1]](https://hangfire.io/pricing).\n" +
      "Fast. Docs\n\n## Sources\n\n1. [Pricing](https://hangfire.io/pricing)\n2. [github.com/a/b](https://github.com/a/b)\n",
  );
  assert.ok(events.some((event) => event.type === "step" && event.detail === "2 sources"));
});

test("a page of an uploaded document is a source without a link", async () => {
  const passage = { type: "passage", title: "handbook.pdf", page: 6, excerpt: null } as const;
  const { llm, prompt } = createScripted({
    async *research() {
      yield { type: "text", delta: "Backups run daily" };
      yield { ...passage, quote: "Backups run daily." };
      yield { ...passage, page: 7, quote: null };
    },
    write: "Backups are daily [S1].",
  });
  const { text, events } = await collect(llm);
  assert.match(prompt("write"), /Backups run daily \[S1\][\s\S]*handbook\.pdf, page 7: \[S2\]/);
  assert.match(text, /daily \[1\]\.\n\n## Sources\n\n1\. handbook\.pdf, page 6\n$/);
  assert.equal(events.filter(({ type }) => type === "passage").length, 2);
});

test("source titles lose tags, line breaks and excess length", async () => {
  const title = `Jobs <!-- --> [2026]\n${"long ".repeat(60)}`;
  const { llm } = createScripted({
    async *research() {
      yield { type: "text", delta: "Fact" };
      yield { type: "source", url: "https://a.dev/post", title };
    },
    write: "Fact [S1].",
  });
  const line = (await collect(llm)).text.split("## Sources\n\n")[1] ?? "";
  assert.match(line, /^1\. \[Jobs \\\[2026\\\] long .*…\]\(https:\/\/a\.dev\/post\)\n$/);
  assert.ok(line.length < 180);
});

test("an ADR without sources says so", async () => {
  assert.match((await collect(createScripted().llm)).text, /## Sources\n\nNo sources were found/);
});

test("a plan that is not JSON falls back to the question and the saved facts", async () => {
  const { llm, prompt } = createScripted({ plan: "Sure, here is the plan!" });
  const { text, events } = await collect(llm, { facts: ["We run .NET 8"] });
  assert.match(text, /^# Which job library\?\n/);
  assert.match(prompt("compare"), /Which job library\?[\s\S]*We run \.NET 8/);
  assert.equal(events.at(-1)?.type, "done");
});

test("a plan in a code fence with too many or missing items is used", async () => {
  const plan = { ...JSON.parse(PLAN), options: ["a", "b", "c", "d", "e"], research: undefined };
  const { events } = await collect(createScripted({ plan: `\`\`\`json\n${JSON.stringify(plan)}\n\`\`\`` }).llm);
  assert.ok(events.some((event) => event.type === "step" && event.detail === "a · b · c · d"));
});

test("a failed or silent step ends the run with an error, and later steps do not start", async () => {
  const failing = createScripted({
    async *research() {
      yield { type: "error", message: "overloaded" };
    },
  });
  const { events } = await collect(failing.llm);
  assert.deepEqual(progress(events), ["plan:running", "plan:done", "research:running", "research:failed"]);
  assert.deepEqual(events.at(-1), { type: "error", message: "overloaded" });
  assert.equal(failing.inputs.compare, undefined);

  const silent = await collect(createScripted({ compare: " " }).llm);
  assert.ok(silent.events.at(-1)?.type === "error");
});

/** Keeps working until it is told to stop. */
async function* hang({ signal }: { signal?: AbortSignal }) {
  yield { type: "text" as const, delta: "line\n" };
  // The timer keeps Node running: a signal's own timeout does not.
  for (let i = 0; i < 500 && !signal?.aborted; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  yield { type: "error" as const, message: "Request aborted" };
}

test("stopping or a timeout ends the run and the model's request", async () => {
  const stop = new AbortController();
  const stopped = createScripted({
    async *compare(input) {
      setTimeout(() => stop.abort(), 20);
      yield* hang(input);
    },
  });
  const { events } = await collect(stopped.llm, { signal: stop.signal });
  assert.equal(events.at(-1)?.type, "error");
  assert.equal(stopped.inputs.compare?.signal?.aborted, true);
  assert.equal(stopped.inputs.write, undefined);

  const slow = await collect(createScripted({ compare: hang }).llm, { timeoutMs: 50 });
  const last = slow.events.at(-1);
  assert.match(last?.type === "error" ? last.message : "", /took too long/);
});

test("the model's request stops when nobody reads the events any more", async () => {
  const { llm, inputs } = createScripted({ write: hang });
  for await (const event of runAdrWorkflow(llm, { messages: [{ role: "user", content: "x" }] })) {
    if (event.type === "text") break;
  }
  assert.equal(inputs.write?.signal?.aborted, true);
});
