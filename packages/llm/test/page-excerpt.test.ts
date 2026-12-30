import assert from "node:assert/strict";
import { test } from "node:test";
import { pickExcerpt } from "../src/page-excerpt.js";
import type { Passage } from "../src/types.js";

const page = (pieces: string[]): Passage => ({ id: "c", title: "policy.pdf", page: 4, pieces });

test("the sentence with the answer's facts is picked, across chunks and languages", () => {
  const chunks = [page(["Şirket farkı öder. "]), page(["İptal ücretsizdir. ", "Üst sınır 4.000 liradır."])];
  assert.equal(pickExcerpt(["The company pays up to 4,000 lira (policy.pdf, page 4)."], chunks), "Üst sınır 4.000 liradır.");
});

test("the page number and file name are not a match", () => {
  assert.equal(pickExcerpt(["See policy.pdf, page 4."], [page(["Our policy has 4 parts."])]), null);
});

test("a claim without facts falls through to the next one", () => {
  const found = [page(["Ask support. ", "Refunds take 30 days."])];
  assert.equal(pickExcerpt(["Source: policy.pdf, page 4", "A refund takes 30 days."], found), "Refunds take 30 days.");
});

test("nothing is picked when nothing matches", () => {
  assert.equal(pickExcerpt(["Unrelated answer."], [page(["Ask support."])]), null);
});
