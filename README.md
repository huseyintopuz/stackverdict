# StackVerdict

**Sourced, evaluated tech decisions as ADRs.**

Ask a stack question — *"Auth.js, Clerk or Better Auth for a Next.js App Router app?"* —
and StackVerdict researches docs, changelogs, GitHub issues, npm data and your own
documents, then writes an [Architecture Decision Record](https://adr.github.io/) where
every claim links to a source. Answers are checked by a verifier and the whole system
is measured against a public eval set.

> 🚧 Built in public, one layer per week. Current: **v0.1 — streaming chat**. See [ROADMAP](docs/ROADMAP.md).

**[Try the live demo](https://stackverdictt.vercel.app)** (5 free answers per day, or bring your own Anthropic key).

![StackVerdict v0.1 streaming an answer](docs/demo/v0.1.gif)

## Why

Picking a library is a research task: docs, issues, release cadence, licenses, your
constraints. LLMs answer these questions confidently and often with outdated facts.
StackVerdict treats that as an engineering problem — tools for fresh data, retrieval
for your context, a verifier for claims, and evals to prove it.

## Architecture

```
apps/web  (Next.js)  ──SSE──▶  apps/api  (Hono, Node)
                                   │
                ┌──────────────────┼──────────────────┐
          packages/llm       packages/db           evals/
          LLMProvider        Postgres + pgvector   dataset + runner
          (Anthropic)        (Drizzle)
```

Planned agent graph (week 5+): `planner → [web researcher ‖ doc analyst ‖ ecosystem stats] → comparator → verifier → ADR writer`.

## Evals

[`evals/dataset.v0.yaml`](evals/dataset.v0.yaml) holds 20 decisions taken from real
production work: real-time messaging, booking concurrency, payments in Turkey,
Next.js → Astro migration, Expo vs bare React Native, and more. Each item lists what a
correct answer must cover and **red flags** — factually wrong claims that fail the item.

| Variant | Questions | Coverage | Red-flag rate | Avg output tokens | Avg latency | Cost / question | Unverifiable sources |
|---|---|---|---|---|---|---|---|
| v0.1 baseline (no tools) | 5 | graded in v0.6 | graded in v0.6 | 2,847 | 13.5 s | $0.0014 | 4 / 5 answers |

Model: `claude-haiku-5-5`. *Cost* is computed from recorded token usage at list price
($0.10 / $0.50 per million input / output tokens); all 10 baseline questions cost $0.014 in total.
*Unverifiable sources* = the model itself states it cannot check the URLs it cites.
This is the gap v0.2 (web search + tool calling) is built to close. Filled in as each layer lands.

**What the baseline showed, and what changed because of it.** Across 10 questions
(the 5 above plus mob-03, mob-04, edit-01, pay-01, cal-01; raw runs in
[`evals/baselines`](evals/baselines)) the raw model hit **zero red flags**. It does not
err so much as hedge — "verify these URLs", "my information may be outdated". A
red-flag rate alone therefore can't show what tools add. From v0.2 the comparison also
includes time-sensitive questions with exact answers (current versions, recent
changes) and a **verified-source rate**. To be clear: this metric change was made
*after* seeing the baseline. These are n=10, single-run results, graded informally by
hand — a direction, not a benchmark.

## Quick start

```bash
cp .env.example .env          # add ANTHROPIC_API_KEY
pnpm install
pnpm db:up                    # Postgres + pgvector in Docker
pnpm --filter @stackverdict/llm build
pnpm dev                      # web → :3000, api → :8787
pnpm eval --limit 3           # baseline eval run
```

## Deploy

Web and API on Vercel, with a free-answer limit (counted in Upstash Redis) so the
public demo can't run up the API bill. Step by step: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Decisions

Architecture decisions for this repo live in [`docs/decisions`](docs/decisions) —
the project follows the format it produces.

## License

MIT
