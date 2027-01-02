# StackVerdict — Project Intelligence

Sourced, evaluated tech decisions as ADRs — a multi-agent research assistant, built in weekly layers.
Current layer: **v0.6 — automatic grading** (see `docs/ROADMAP.md`).

## Stack
- pnpm 10 workspaces monorepo · Node ≥ 22 (`.nvmrc`) · TypeScript 5.9 (`strict`, `noUncheckedIndexedAccess`)
- **Web:** Next.js 16 (App Router, Turbopack) · React 19 · Tailwind CSS v4 (tokens in `app/globals.css`, ADR 0002)
- **API:** Hono 5 on `@hono/node-server` · Zod 4 for request validation · SSE streaming
- **LLM:** `@anthropic-ai/sdk` behind the `LLMProvider` interface (`packages/llm`)
- **DB:** PostgreSQL 18 + pgvector (Docker locally, Neon in production) · Drizzle ORM + drizzle-kit
- **Limits:** Upstash Redis for the free-answer counters (`packages/limits`, ADR 0004)
- **Hosting:** Vercel — web (root `apps/web`) and API (root `apps/api`) as two projects
- **Evals:** YAML dataset + `tsx` runner (`evals/`)

---

## Project Structure

```
apps/
  web/                # Next.js UI — talks to the API only over HTTP/SSE
    app/              # Routes, layout, client components
  api/                # Hono server
    src/compose.ts    # Composition root: reads env (Zod), builds deps
    src/index.ts      # Vercel entry: default-exports the composed app
    src/node-server.ts# Local Node server (pnpm dev)
    src/create-app.ts # createApp(deps) — routes only, deps injected
packages/
  llm/                # LLMProvider interface + vendor implementations
  db/                 # Drizzle schema, migrations (drizzle/), createDb()
  limits/             # UsageLimiter: Redis (prod) + in-memory (local dev)
  tools/              # Read-only lookups for the model: npm, GitHub (ADR 0005)
  documents/          # Uploaded files: text, chunks, embeddings (ADR 0006)
  agents/             # ADR workflow: plan → research → compare → write, LangGraph.js (ADR 0008)
evals/                # dataset.v1.yaml, runners, judge, scores.json (checked by CI); results/ is git-ignored
docs/
  ROADMAP.md          # Weekly layers and "done when" criteria
  decisions/          # ADRs for this repo (NNNN-kebab-title.md)
docker/init.sql       # Enables the pgvector extension
```

---

## Architecture Rules

### Layering (strict top-down)

```
apps/web  ──HTTP/SSE──▶  apps/api (routes)
                              ↓
                     packages/agents (ADR workflow)
                              ↓
                packages/llm      packages/db
```

- `apps/web` never imports from `packages/llm` or `packages/db` — it only calls the API.
- `packages/*` never import from `apps/*`. Packages do not import each other unless an ADR says so (only `agents` → `llm`, ADR 0008).
- Routes in `app.ts` validate input, call injected deps and stream results — no vendor SDK calls, no SQL.
- `createApp({ ... })` receives everything it needs as dependencies. Only `compose.ts` reads `process.env` for the API.
- **Vendor SDKs live only in their package.** `@anthropic-ai/sdk` is imported only in `packages/llm/src/anthropic.ts`; `drizzle-orm`/`postgres` only in `packages/db`; `@upstash/redis` only in `packages/limits/src/redis-limiter.ts`; `unpdf` and the Voyage API only in `packages/documents`; `@langchain/*` only in `packages/agents`.

### LLM Provider Seam (Mandatory)
- All model calls go through `LLMProvider.streamChat()`. Adding a vendor (OpenAI, mock) = a new class in `packages/llm` + a branch in `createProviderFromEnv()`. Routes, agents and evals must not change.
- `StreamEvent` (`text` | `tool` | `source` | `passage` → `done` | `error`) is the contract between provider, API and UI. Changing it means updating `packages/llm/src/types.ts`, the SSE route and `apps/web` in the same change.
- The chat stream carries one more event, `fact` (`FactEvent` in `apps/api/src/types.ts`), added by the route for each project fact it finds in the message (ADR 0007). `POST /adr` also sends `step` (`StepEvent` in `packages/agents`).
- Providers **never throw** during streaming — they yield `{ type: "error", message }`. Always pass `signal` through so the UI's stop button aborts the upstream request.
- Model ids come from env (`LLM_MODEL`), never hardcoded in routes. Default lives in one place (`createProviderFromEnv`).
- **The chat uses the provider directly; only the ADR workflow uses LangGraph** (ADR 0008). LangChain's model and tool classes are not used.
- **Links in an ADR are written by code.** The model cites `[S1]`; `packages/agents/src/sources.ts` turns that into a link and removes every URL no tool or search returned. Keep it that way.

### API Rules
- Every request body is parsed with a Zod schema via `safeParse`; invalid input returns `400` with `{ error: "invalid_body", issues }`.
- Streaming endpoints use `streamSSE`; event name = `StreamEvent.type`, data = `JSON.stringify(event)`.
- CORS is restricted to `WEB_ORIGIN`. Do not use `origin: "*"`.
- Responses return raw objects — no mapper/converter layers between the provider/DB result and the response.
- **Spend guard (ADR 0003, 0004, 0005):** answers on the server's key go through `UsageLimiter` (per-visitor and per-day limits in `apps/api/src/constants.ts`; Redis in production, required on Vercel). Never add a route that calls the provider on the server key without it.
- Routes that call the model open with `openAccess(c, deps, cost)`; an ADR costs two free answers (ADR 0008).
- **Visitor keys (`X-User-Api-Key`):** used for that request only — never log, store or echo them. Requests with a visitor key skip the free limit.
- **Uploads (`X-Document-Key`, ADR 0006):** the browser's secret is hashed on arrival and never logged or stored. Uploads have their own `UsageLimiter`. Never log document text; database errors contain it.
- **Project memory (`facts`, ADR 0007):** the browser stores the facts and sends them with each question; the server never stores or logs them. Only the user's own words may be saved — keep the quote check in `project-memory.ts`. Changes to `MEMORY_PROMPT` need `pnpm eval:saving`.
- Test UI and limits with `LLM_PROVIDER=mock`, not the real API.

### Web Rules
- **This is Next.js 16 — read `apps/web/AGENTS.md` and the guides in `apps/web/node_modules/next/dist/docs/` before writing Next.js code.** APIs differ from older versions.
- `apps/web/AGENTS.md` is regenerated by `next dev`; do not hand-edit its managed blocks.
- Mark client components with `"use client"` only where state/effects are needed; prefer server components otherwise.
- Use `fetch` + `readSSE` (`app/sse.ts`) for streaming — `EventSource` cannot POST.
- Before sending chat history to the API, drop empty or errored turns (the API rejects empty `content`).

### Database Rules
- Schema changes go in `packages/db/src/schema.ts`, then `pnpm db:generate` → commit the generated SQL in `packages/db/drizzle/`. Never edit a generated migration that has already been applied.
- Embedding size is `EMBEDDING_DIMENSIONS` — never hardcode the number elsewhere.
- **Every document query filters by `owner_hash` and `expires_at`**, and vector search sets `hnsw.iterative_scan`; without it a visitor's own chunks can be missed (ADR 0006).
- Vector search uses the HNSW cosine index (`vector_cosine_ops`). If pgvector becomes a bottleneck, measure first and record a new ADR.

---

## Code Rules

### Components (apps/web)
- One component per file; filename = component in kebab-case (`chat-message.tsx` exports `ChatMessage`).
- **No sub-components inside another component's file.** Every function returning JSX lives in its own `.tsx` file.
- Props interface above the component, named `[ComponentName]Props`.
- Named exports only, except where Next.js requires a default export (`page.tsx`, `layout.tsx`, `next.config.ts`).
- Style with Tailwind utility classes built on the theme tokens (`bg-bg`, `text-fg`, `text-muted`, `border-border`, `bg-accent`, `text-danger`). No inline `style={{}}`, no component-specific global classes, and never hardcode colors in components (no hex, no arbitrary `bg-[#…]`). New colors go into `@theme` in `globals.css`, with a dark-mode value.
- Extract repeated JSX (message rows, meta lines, buttons) into a shared component the second time it appears.
- Keep `page.tsx` a thin orchestrator: logic goes into hooks (`use-*.ts`), presentation into components.

```tsx
// ✅
interface ChatMessageProps {
  message: ChatMessageView;
  isStreaming: boolean;
}

export function ChatMessage({ message, isStreaming }: ChatMessageProps) { ... }

// ❌
export default ({ message }) => { ... }
```

### TypeScript
- `strict: true` and `noUncheckedIndexedAccess` — no exceptions, no `// @ts-ignore`.
- No `any`. Use `unknown` and narrow (Zod for anything from the network, env or files).
- `interface` for object shapes; `type` for unions, intersections, function signatures.
- Types shared across files go in a dedicated types file (`types.ts` in the package / `app/types.ts` in web) and are imported.
- Derive types from Zod schemas with `z.infer` instead of declaring them twice.
- Annotate return types on exported/public functions.
- **ESM + NodeNext:** relative imports in `apps/api`, `packages/*` and `evals` end with `.js` (`import { x } from "./types.js"`).
- Prefer one destructure with defaults over multiple `const` reads from the same object.

### API / External Data Safety
- Always use optional chaining and fallbacks on arrays from external sources (LLM output, npm/GitHub APIs, DB jsonb): `items?.map(...) ?? []`.
- Types modelling external responses mark possibly-missing fields optional.
- **ID consistency:** the ID you send to an API/DB and the ID you match results on must come from the same field. Ask: "Which ID did I send? Which ID am I matching on? Are they the same?"

### State Management (apps/web)
- Group related fields into one typed `useState<T>({...})` with a typed `setField` helper; keep unrelated UI flags (`busy`, `error`) separate.
- Derive combined flags once (in the hook) and pass the ready value as a prop.

### Hooks
- Prefix `use`, one concern per hook, never return JSX.
- Side effects only inside `useEffect`; clean up (abort controllers, timers) on unmount.

### Constants
- Prompts, option lists, limits and config live in constants files and are imported — not inline in routes or components (e.g. move `SYSTEM_PROMPT` to `prompts.ts` when a second prompt appears).

### Control Flow
- Do not use `switch-case` — use object/record lookups.
- Max file length **200 lines**, max function length **40 lines**. Split immediately when exceeded.

### Naming
| Thing | Convention | Example |
|-------|-----------|---------|
| Files | kebab-case | `chat-message.tsx`, `anthropic.ts` |
| Components / Classes | PascalCase | `ChatMessage`, `AnthropicProvider` |
| Hooks | camelCase + `use` | `useChatStream` |
| Functions / variables | camelCase | `createProviderFromEnv` |
| Types / Interfaces | PascalCase | `StreamEvent` |
| Constants | UPPER_SNAKE_CASE | `EMBEDDING_DIMENSIONS` |
| DB columns | snake_case in SQL, camelCase in TS | `input_tokens` → `inputTokens` |
| Workspace packages | `@stackverdict/<name>` | `@stackverdict/llm` |

**Language: English only** for all identifiers, file names, comments, commit messages, ADRs and UI text.
Turkish is never used in code (no `geceSayisi`, `dovizLabel`). The only exceptions are eval dataset content that quotes real-world sources.

---

## Evals & Decisions
- **Quality gate:** CI fails when `evals/scores.json` is older than the chat prompt, lookup tools, judge prompt or questions, or below the limits in `evals/score.ts`. After such a change run `pnpm eval:score` (needs `GITHUB_TOKEN` or an unused hourly GitHub limit) and commit the file. Never edit it by hand or lower a limit to get a green check.
- Any change to prompts, the provider or (later) agents must be followed by `pnpm eval --limit 3` and a note of score · cost · latency in the PR.
- `evals/dataset.v1.yaml` items are versioned data: don't edit an item's meaning in place — add a new item or bump the dataset version.
- Architecture-level changes (new package, new vendor, new datastore, framework adoption) require an ADR in `docs/decisions/` using the existing format (Status · Date · Context · Decision · Consequences).
- Each roadmap week ends with a working deploy, an eval run, a demo and a tagged release (`v0.x`).

---

## Commands

```bash
pnpm install
cp .env.example .env            # set ANTHROPIC_API_KEY
pnpm db:up                      # Postgres + pgvector (Docker)
pnpm dev                        # builds API deps, then web :3000 + api :8787
pnpm typecheck                  # all workspaces
pnpm test                       # unit tests (no API spend)
pnpm build                      # all workspaces
pnpm db:generate / db:migrate   # Drizzle migrations
pnpm eval --limit 3             # baseline eval run
pnpm eval:memory / eval:saving  # project memory: is it used / is it saved every time
pnpm eval:adr --ids pay-01      # chat answer vs ADR, up to $0.06 per question
pnpm eval:judge baselines/x.json  # grades saved answers, about $0.0006 each
pnpm eval:score                 # asks and grades all 20 questions, about $0.05, writes evals/scores.json
pnpm eval:check                 # what CI runs: is scores.json current and good enough (free)
pnpm eval:sources baselines/x.json  # do linked pages back the claims, about $0.005 per answer
```

- Deploy: two Vercel projects, web (root `apps/web`) and API (root `apps/api`, `vercel.json`) — see `docs/DEPLOY.md`. New API env vars must also be set in the API's Vercel project.

- `packages/llm` and `packages/db` are consumed via `dist/`. After changing them, rebuild (`pnpm --filter @stackverdict/llm build`) or restart `pnpm dev`.
- CI (`.github/workflows/ci.yml`) builds the packages, runs `pnpm typecheck`, `pnpm test` and `pnpm eval:check`, and builds the web app — run the same locally before pushing.

### Environment
| Variable | Used by | Required |
|---|---|---|
| `LLM_PROVIDER` | `packages/llm` (`anthropic` default, `mock` = no API spend) | No |
| `ANTHROPIC_API_KEY` | `packages/llm` | Yes (unless `LLM_PROVIDER=mock`) |
| `LLM_MODEL` | `packages/llm` (default `claude-sonnet-5-5`) | No |
| `DATABASE_URL` | `apps/api` → `packages/db`, drizzle-kit | For uploads (off without it) |
| `VOYAGE_API_KEY` | `apps/api` → `packages/documents` (mock vectors locally without it) | For uploads on Vercel |
| `API_PORT` / `WEB_ORIGIN` | `apps/api` | No (8787 / localhost:3000) |
| `TRUST_PROXY` | `apps/api` (plain Node only) — read client IP from `X-Forwarded-For` | No (false) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | `apps/api` → `packages/limits` (also accepts `KV_REST_API_*`) | On Vercel |
| `GITHUB_TOKEN` | `apps/api` → `packages/tools`, `evals` (read-only; without it 60 requests/hour) | Recommended on Vercel |
| `NEXT_PUBLIC_API_URL` | `apps/web` — read from `apps/web/.env.local`, not root `.env` | No |

New env vars must be added to `.env.example` (with an empty/placeholder value) and this table.

---

## Do Not
- Do not commit `.env`, API keys or real secrets — `.env.example` holds placeholders only.
- Do not import a vendor SDK outside its package, or call `process.env` inside `createApp`/routes.
- Do not hardcode model ids, embedding dimensions, ports or origins.
- Do not let a provider throw mid-stream — yield an `error` event.
- Do not use LangChain/LangGraph outside `packages/agents`, or add another agent framework without an ADR.
- Do not import `packages/*` from `apps/web`.
- Do not use `any`, `@ts-ignore`, `switch-case`, default-exported anonymous components or inline styles.
- Do not define more than one component per file.
- Do not use Turkish identifiers.
- Do not edit applied migrations or the managed blocks of `apps/web/AGENTS.md`.
- Do not claim a performance or quality improvement without an eval run to back it.

---

## Git
- Branches: `feat/`, `fix/`, `chore/`, `refactor/`, `docs/`, `eval/`
- Commits: Conventional Commits (`feat(api): add tool-calling route`), scope = workspace name (`web`, `api`, `llm`, `db`, `evals`)
- One feature or fix per PR; PRs touching prompts/LLM/agents include eval numbers.
