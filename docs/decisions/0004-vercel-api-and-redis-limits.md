# ADR 0004 — API on Vercel, free-answer counters in Upstash Redis

- Status: accepted
- Date: 2026-12-14
- Supersedes: the "in-memory counters / Render" parts of ADR 0003

## Context

ADR 0003 kept the free-answer counters in memory and planned the API on Render's free
plan. Render's free plan sleeps after ~15 minutes idle, so the first visitor after a
quiet period waits about a minute — a poor first impression for a portfolio demo — and
every wake-up resets the counters. Running the API on Vercel instead removes the cold
wait and puts web and API on one platform, but Vercel runs it as functions: several
instances, each with its own memory, so in-memory counters would not hold the limit.

## Decision

- **Deploy the API to Vercel** as its own project (root `apps/api`). Vercel detects Hono
  from `src/index.ts`, which default-exports the app. `src/node-server.ts` keeps a plain
  Node server for local dev.
- **Keep the counters in Upstash Redis** (new package `@stackverdict/limits`, the only
  place `@upstash/redis` is imported). Each reserve/release is one Lua script, so
  parallel requests cannot overshoot a limit. Limits are unchanged: 5 per visitor per
  24 h, 100 per UTC day.
- Local dev without Redis falls back to the in-memory limiter. On Vercel the API refuses
  to start without Redis, so the limit can never silently stop working.
- On Vercel the visitor id is the client IP from `x-real-ip` / `x-forwarded-for`, which
  Vercel overwrites to prevent spoofing.
- Render (`render.yaml`) is dropped.

## Consequences

- No cold-start wait; counters survive restarts and are shared by every instance.
- One more managed service (Upstash, free tier) and two secrets
  (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`; the Vercel Marketplace may
  provide them as `KV_REST_API_URL` / `KV_REST_API_TOKEN`, which are also accepted).
- `UsageLimiter.reserve` is now async (one Redis round trip per free answer).
- Postgres arrives in v0.3; if it is hosted by then, the counters could move there.
  Revisit only if keeping both stores becomes a burden.
