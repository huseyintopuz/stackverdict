# Baselines

Tracked copies of eval runs that later layers are compared against
(`evals/results/` is git-ignored).

## v0.1 — raw model, no tools (2026-12-14)

| File | Questions |
|---|---|
| `2026-12-14T18-04-47-380Z_baseline.json` | rt-01, rt-02, fw-01, fw-02, df-01 |
| `2026-12-14T18-13-43-980Z_baseline.json` | mob-03, mob-04, edit-01, pay-01, cal-01 |

All 10 answers finished with `stopReason: "end_turn"` (none truncated).

Excluded runs:

- `2026-12-14T17-37-51-775Z` — invalid: `max_tokens` was 2048 and 4 of 5 answers were
  cut off. This run led to stop-reason tracking and the higher token limit in `run.ts`.
- `2026-12-14T18-08-14-880Z` — valid, but the same five questions as `18-13-43`;
  kept out so each question appears once. A repeat run, not a second sample set.

## v0.2 — fresh facts, raw model vs tools (2026-12-29)

Model `claude-haiku-5-5`, `dataset.fresh.v0.yaml`, one run per question.

| File | Variant | Questions |
|---|---|---|
| `2026-12-29T20-39-07-681Z_fresh-baseline.json` | raw model | fresh-01 to fresh-05 |
| `2026-12-29T20-47-41-232Z_fresh-tools.json` | `--tools` | fresh-01 to fresh-03 |
| `2026-12-29T20-48-23-015Z_fresh-tools.json` | `--tools` | fresh-04, fresh-05 |

An earlier `--tools` run stopped on a GitHub rate limit in the grader and saved no results. The
runner now reads expected values before the first model call.

## v0.3 — document questions, raw model vs document search (2026-12-30)

Model `claude-haiku-5-5`, `dataset.documents.v0.yaml`, one run per question.

| File | Variant | Questions |
|---|---|---|
| `2026-12-30T13-29-33-850Z_documents-baseline.json` | raw model | doc-01 to doc-08 |
| `2026-12-30T13-30-17-817Z_documents.json` | `--documents` | doc-01 to doc-08 |
| `2026-12-30T13-35-48-571Z_documents-named-pages.json` | `--documents`, after pages named in the text became sources | doc-01, doc-05, doc-06 |
| `2026-12-30T18-20-09-942Z_documents-own-words.json` | `--documents`, after the prompt asked for the model's own words in the language of the question | doc-01 to doc-08 |

The last run is the one in the README. Its file says 4 / 6 right pages, as measured. doc-01 and doc-06
wrote "the handbook (page 6)" without the file name, which was not matched then. Replaying the saved
answers through the fixed matching gives 6 / 6; the model was not asked again.

An earlier raw-model run is left out: three of its questions could be hit by listing common practice
("often 50%"), so they were replaced with questions that have unusual values. The raw model's
answers to doc-07 and doc-08 are not counted in the README, because it had no document to check.
