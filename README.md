# StackVerdict

**Sourced, evaluated tech decisions as ADRs.**

Ask a stack question — *"Auth.js, Clerk or Better Auth for a Next.js App Router app?"* —
and StackVerdict researches docs, changelogs, GitHub issues, npm data and your own
documents, then writes an [Architecture Decision Record](https://adr.github.io/) where
every claim links to a source. Answers are checked by a verifier and the whole system
is measured against a public eval set.

> 🚧 Built in public, one layer per week. Current: **v0.1 — streaming chat**. See [ROADMAP](docs/ROADMAP.md).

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

| Variant | Coverage | Red-flag rate | Avg cost | Avg latency |
|---|---|---|---|---|
| baseline (no tools) | — | — | — | — |

*Filled in as each layer lands.*

## Quick start

```bash
cp .env.example .env          # add ANTHROPIC_API_KEY
pnpm install
pnpm db:up                    # Postgres + pgvector in Docker
pnpm --filter @stackverdict/llm build
pnpm dev                      # web → :3000, api → :8787
pnpm eval --limit 3           # baseline eval run
```

## Decisions

Architecture decisions for this repo live in [`docs/decisions`](docs/decisions) —
the project follows the format it produces.

## License

MIT
