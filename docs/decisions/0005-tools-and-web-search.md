# ADR 0005 — Tool calling with Anthropic web search, npm and GitHub

- Status: accepted
- Date: 2026-12-29
- Supersedes: the "100 answers per UTC day" limit in ADR 0003 and 0004, once web search ships

## Context

The v0.1 baseline hedged instead of erring: 4 of 5 answers said the model could not
check the sources it cited. v0.2 is done when answers cite live URLs, so the model needs
fresh data: web search, npm and GitHub.

Search costs far more than the answer itself. A v0.1 answer costs ~$0.0014 on
`claude-haiku-5-5`; one Anthropic web search costs $0.01 plus the tokens of its results.
The Anthropic account runs on a one-time $5 prepaid credit, not a monthly allowance
(ADR 0003 called it a $5/month limit). The demo is a portfolio piece, so expected traffic is a few visitors who come from GitHub, but its URL is public
and still needs a cap.

Options for search (list prices, December 2026):

| Option | Per 1,000 searches | Free allowance | New vendor and key |
|---|---|---|---|
| Anthropic web search | $10 | none | no |
| Tavily (basic) | $8 | 1,000 / month | yes |
| Brave Search | $5 | $5 credit / month | yes |
| Exa | from $4 | $10 credit / month | yes |

## Decision

- **Web search is Anthropic's server tool**, declared only in `packages/llm/src/anthropic.ts`.
  At this traffic the price gap is small, and it needs no new account or secret, returns
  citations with each answer, and bills a visitor's searches to their own key when they
  bring one.
- **At most 2 searches per answer** (`max_uses`), called directly by the model
  (`allowed_callers: ["direct"]`, no dynamic filtering) so the search cap also holds when
  a paused turn is continued or one of our own tools ran in between.
- **npm and GitHub are our own tools** in a new package, `@stackverdict/tools`. It does not
  import other packages; the API's composition root passes the tools to the provider.
  Tool inputs and external responses are parsed with Zod.
- **The provider runs the tool loop** behind `LLMProvider.streamChat()`, with a fixed limit
  on rounds. It handles `tool_use` and `pause_turn`. A failed tool is returned to the
  model as an error result and never thrown.
- **`StreamEvent` gains two events**: one for tool activity ("Searching…") and one for
  sources. Provider, SSE route and web change together.
- **Free answers per UTC day drop from 100 to 20** in the same change that enables search.
  The limit of 5 per visitor per 24 hours stays.
- No agent framework: this uses the raw SDK (ADR 0001).

## Consequences

- Searches cost at most $0.02 per answer and $0.40 per day on the server key. If the daily
  cap were hit every day, the $5 credit would be used up in under two weeks and the demo
  would stop until credit is added. With auto-reload off, that is also the most it can
  cost. If that happens, lower the cap or move search to Tavily's free allowance.
- A full eval run (20 questions) can cost up to $0.40 in searches, from the same credit.
- Web search is tied to Anthropic. Another `LLMProvider` would need its own search, for
  example Tavily as a tool in `@stackverdict/tools`.
- GitHub allows 60 unauthenticated requests per hour per IP, so production needs a
  read-only `GITHUB_TOKEN` (new secret in the API's Vercel project).
- Text from the web, npm and GitHub is untrusted input to the model. The tools are
  read-only, so injected instructions cannot change anything through them.
- Chat history sent to the API stays text only, so search results are not carried into the
  next question; the model searches again if it needs them.
