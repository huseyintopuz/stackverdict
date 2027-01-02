# Evals

`dataset.v1.yaml` — 20 technical decisions taken from real production work
(booking platforms, omnichannel CRM, rental calendars, Expo apps).

Each item has:

| field | meaning |
|---|---|
| `must_cover` | points a correct answer has to address |
| `must_cite` | source types that should back the answer |
| `red_flags` | factually wrong claims — asserting one fails the item |
| `sources` | official pages that confirm the factual points |
| `verified` | `true` when the factual points were found in `sources` |

**v0 → v1.** All runs up to v0.5 used `dataset.v0.yaml`, which was never checked and is kept unchanged. For v1, Claude
compared every factual point with the official pages on 2027-01-02. Points of engineering judgement, such as "time to
market vs control", have no source. Six questions changed:

- rt-02: SignalR now has an opt-in stateful reconnect, so "never replays" became "not by default".
- df-01: the old point gave TanStack Query credit for devtools and persistence, which SWR has too.
- mob-01: new point, Notifee and react-native-encrypted-storage are archived.
- be-01: Supabase replaces the `service_role` key with secret keys.
- book-01: "no guest details" became "no full guest details". The Airbnb and Booking.com pages only speak of blocked
  dates, so this point is the least certain one.
- cal-01: virtual rendering added as an example for performance.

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
pnpm eval:adr --ids pay-01 --budget 0.1    # chat answer and ADR side by side, up to $0.06 per question
pnpm eval:judge baselines/<run>.json --budget 0.05  # grades saved answers, about $0.0006 each
pnpm eval:score                # asks and grades all questions, about $0.05, and writes scores.json
pnpm eval:check                # checks scores.json for free, as CI does
pnpm eval:sources baselines/<run>.json --budget 0.05  # checks claims against their links, about $0.005 per answer
LLM_PROVIDER=mock pnpm eval --tools # test the runner without API spend
pnpm --filter @stackverdict/evals check:links baselines/*.json  # links in saved runs, free
```

With `--tools`, web searches cost up to $0.02 per question on top of the tokens.

**The judge** (`judge.ts`) is a model that decides for each `must_cover` point whether the answer makes it, and for each
red flag whether the answer asserts it. It has to quote the answer, and code checks the quote: a "yes" whose words are
not in the answer counts as no. A reply it cannot read is an error, not a low grade.

**The source check** (`source-check.ts`) opens each page an answer links to and asks the model whether the page backs the
sentence next to the link: `supports`, `partly`, `contradicts` or `silent`. The model has to quote the page, and code
checks the quote. Pages that cannot be read are `unreadable`, not wrong. Use it to find links worth reading: many of
its warnings are false alarms (see `baselines/README.md`).

**The quality gate** (`score.ts`) keeps API keys out of GitHub: `pnpm eval:score` runs on a developer's machine, its
`scores.json` is committed, and CI only checks that file. CI fails when the chat prompt, lookup tools, judge prompt or
questions changed after the measurement, when the answers cover less than 74% of the points, or when one asserts a red
flag. What it does not see:
- web search is off in this measurement, because it is most of the cost and its results change daily;
- ADRs, answers about documents, and changes to the provider code or to `LLM_MODEL` on the server;
- drops of a few points, which are as large as the difference between two runs of the same prompt;
- a file edited by hand. It is a reminder for honest people, not a security check.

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
