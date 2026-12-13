# ADR 0001 — Monorepo and core stack

- Status: accepted
- Date: 2026-12-11

## Context

StackVerdict is built in weekly layers (chat → tools → RAG → memory → workflow →
evals → multi-agent). Every layer must ship on its own and be measurable against
the same eval set. The author's strongest skills are TypeScript, React/Next.js,
Node.js and real-time systems.

## Decision

- **pnpm workspaces monorepo**: `apps/web`, `apps/api`, `packages/llm`, `packages/db`, `evals`.
- **TypeScript end to end**, including agent orchestration (LangGraph.js, from week 5).
- **Hono on Node** for the API: small, standards-based (`Request`/`Response`), first-class SSE.
- **Next.js** for the UI. No mobile client.
- **PostgreSQL + pgvector** for relational data, embeddings and eval results in one store.
- **Drizzle ORM**: typed schema, native `vector` column and HNSW index support.
- **LLM behind an `LLMProvider` interface** (`packages/llm`). Anthropic first; OpenAI can be added without touching routes or agents.
- **No agent framework before week 5.** Weeks 1–4 use the raw SDK so the abstractions are understood before they are adopted.

## Consequences

- One language and one package manager across the whole system.
- A separate vector DB is avoided; if pgvector becomes the bottleneck, that is measured first and recorded as a new ADR.
- Streaming is SSE (server → client). If the UI later needs client → server events mid-run (e.g. cancelling a single agent), WebSockets are reconsidered.
