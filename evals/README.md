# Evals

`dataset.v0.yaml` — 20 technical decisions taken from real production work
(booking platforms, omnichannel CRM, rental calendars, Expo apps).

Each item has:

| field | meaning |
|---|---|
| `must_cover` | points a correct answer has to address |
| `must_cite` | source types that should back the answer |
| `red_flags` | factually wrong claims — asserting one fails the item |
| `verified` | `false` until checked against current official docs |

Verdicts are deliberately not fixed: most stack decisions depend on context, so we
grade reasoning, coverage and factual accuracy instead of a single "right" library.

```bash
pnpm eval --limit 3              # baseline: raw model, no tools
pnpm eval --variant multi-agent  # later weeks
```

Results land in `evals/results/` (git-ignored). Week 6 adds an LLM judge and
citation verification; scores are tracked per run in the `eval_results` table.
