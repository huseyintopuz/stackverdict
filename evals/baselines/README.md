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
