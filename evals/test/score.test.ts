import assert from "node:assert/strict";
import { test } from "node:test";
import { findProblems, fingerprint, summarize, type Run, type Scores } from "../score.js";
import { Question } from "../types.js";

const question = (id: string, points: string[]): Question => Question.parse({ id, category: "c", question: "Q?", must_cover: points, verified: true });
const dataset = [question("a", ["1", "2"]), question("b", ["3", "4"])];
const run = (a: boolean[], b: boolean[], redFlags = 0): Run => ({
  runId: "r", cost: 0, failedLookups: 0, questions: { a: { covered: a, redFlags }, b: { covered: b, redFlags: 0 } },
});
const scores = (...runs: Run[]): Scores => ({ model: "m", judge: "m", fingerprint: fingerprint(dataset), runs, sources: null });
const limits = { minCoverage: 0.7, maxRedFlags: 0 };

test("coverage counts points, and runs are averaged", () => {
  assert.deepEqual(summarize([run([true, true], [true, false], 1), run([true, true], [true, true])]), { coverage: 0.875, redFlags: 0.5 });
});

test("good and current scores pass", () => {
  assert.deepEqual(findProblems(scores(run([true, true], [true, false])), dataset, limits), []);
});

test("a drop in coverage and a red flag fail", () => {
  const problems = findProblems(scores(run([true, false], [true, false], 1)), dataset, limits);
  assert.equal(problems.length, 2);
  assert.match(problems[0] ?? "", /50\.0% of the points; at least 70\.0%/);
  assert.match(problems[1] ?? "", /red flags/);
});

test("scores from before a change of the questions fail", () => {
  const changed = [question("a", ["1", "2 and more"]), dataset[1] ?? question("b", [])];
  assert.match(findProblems(scores(run([true, true], [true, true])), changed, limits).join(), /eval:score/);
});

test("a missing grade fails instead of raising the average", () => {
  assert.match(findProblems(scores(run([true, true], [true])), dataset, limits).join(), /every point/);
});
