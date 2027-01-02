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

`dataset.fresh.v0.yaml` — 5 short questions with one exact, time-sensitive answer (latest
versions, end-of-life dates). `expected` holds the accepted values, or says where to read
the true value when the eval runs.

`dataset.documents.v0.yaml` — 8 questions about `documents/handbook.md`, the handbook of a made-up
company. `expected_pages` lists the pages the answer has to cite.

`dataset.memory.v0.yaml` — 9 scenarios of one or two earlier conversations and, in four of them, a
question in a new one. The others check what is saved, and that pasted instructions, undecided options
and keys are not.

```bash
pnpm eval --limit 3                 # baseline: raw model, no tools
pnpm eval --tools                   # same prompt, tools and search limit as the live API
pnpm eval --dataset fresh --tools   # fresh facts, graded automatically
pnpm eval --dataset documents --documents  # searches the handbook; needs pnpm db:up and DATABASE_URL
pnpm eval:memory                    # project memory; --no-memory asks only the final questions
pnpm eval:saving 20                 # looks for facts in each message 20 times, without answering
pnpm eval:adr --ids pay-01 --budget 0.1    # chat answer and ADR side by side, up to $0.05 per question
LLM_PROVIDER=mock pnpm eval --tools # test the runner without API spend
pnpm --filter @stackverdict/evals check:links baselines/*.json  # links in saved runs, free
```

With `--tools`, web searches cost up to $0.02 per question on top of the tokens.

What each run measures without a judge:

- **Links** — `live` (opens), `dead` (404, 410 or no such domain) or `unknown` (the site blocked
  the check). A live link is not proof that the page supports the claim.
- **Returned by a tool or search** — the model got the URL from a lookup instead of memory.
- **Facts** — the answer contains the expected value.
- **Right pages cited** — every page in `expected_pages` is among the answer's sources.

With `--documents` the runner waits between questions, because Voyage allows 3 requests per minute
without a card. Eight questions take about 4 minutes. If it stops at once with HTTP 429, nothing has
been spent on answers yet: wait a minute and start again.

Results land in `evals/results/` (git-ignored). Week 6 adds an LLM judge and
citation verification; scores are tracked per run in the `eval_results` table.
