# ADR 0003 — Spend guard and bring-your-own-key for the public demo

- Status: accepted (counter storage and hosting superseded by ADR 0004)
- Date: 2026-12-14

## Context

The deployed demo answers with the project's Anthropic key, and the account has a
$5/month spend limit. A public `/chat` endpoint would let anyone (or any script) use
that budget up and take the demo down for everyone. Asking every visitor for their
own key instead would make the demo unusable for most people looking at it.

## Decision

- **Free answers on the server key, limited in the API** (`UsageLimiter`):
  - 5 answers per visitor (client IP) per rolling 24 hours;
  - 100 answers per UTC day across all visitors — the hard ceiling on cost
    (~$0.14/day on `claude-haiku-5-5` at ~$0.0014 per answer).
- An answer is counted when it **starts**, because a stopped answer still costs tokens.
  It is given back only if the provider fails before sending any text.
- Over the limit, `/chat` returns `429 { error: "free_limit_reached", scope, retryAfterSeconds }`
  and never calls the provider. The UI shows how many free answers are left
  (`X-Free-Answers-Remaining`).
- **Bring your own key:** a visitor may send their own key in `X-User-Api-Key`. That request
  uses a provider built for the key, skips the limit, and the key is never logged or stored.
  The browser keeps it in `sessionStorage` (this tab only). It goes through the API, not
  straight to the vendor, so the web app still talks only to the API.
- `LLM_PROVIDER=mock` streams a canned answer so UI and limits can be tested without spend.

## Consequences

- Worst-case daily spend on the server key is bounded by the daily cap.
- Counters are in memory: they reset on restart and assume one API instance. If the demo
  is abused or scaled out, move them to Postgres or Redis.
- IP-based limits can be dodged with new IPs; the daily cap still bounds the cost.
  Behind a host proxy, `TRUST_PROXY=true` is required or every visitor shares one IP.
- Visitor keys pass through our server, so the API must stay HTTPS-only in production.
