# Deploy

The web app runs on **Vercel**, the API on **Render** (free plan). No database is
needed until v0.3. Do these steps in order: the API URL goes into Vercel, and the
Vercel URL goes back into the API's CORS setting.

## 1. API on Render

1. Sign in to [Render](https://render.com) with GitHub and allow access to this repo.
2. **New → Blueprint**, pick the repo. Render reads [`render.yaml`](../render.yaml) and
   creates the `stackverdict-api` web service.
3. When asked for the secret values:
   - `ANTHROPIC_API_KEY` — your Anthropic key.
   - `WEB_ORIGIN` — leave a placeholder for now (e.g. `https://example.com`); set it in step 3.
4. Wait for the first deploy, then open `https://<your-service>.onrender.com/health`.
   It should return `{"ok":true,"provider":"anthropic"}`.

What `render.yaml` sets for you: Node 22, the build (`@stackverdict/api` and the
packages it depends on), `TRUST_PROXY=true` so the free-answer limit sees real client
IPs, `LLM_MODEL=claude-haiku-5-5`, and a health check on `/health`. Only changes under
`apps/api`, `packages/llm` or the lockfile trigger a redeploy.

## 2. Web on Vercel

1. Sign in to [Vercel](https://vercel.com) with GitHub → **Add New → Project** → this repo.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js and pnpm.
3. Add the environment variable `NEXT_PUBLIC_API_URL` = `https://<your-service>.onrender.com`
   (no trailing slash).
4. Deploy and note the production URL, e.g. `https://stackverdict.vercel.app`.

## 3. Connect them

1. In Render → `stackverdict-api` → **Environment**, set `WEB_ORIGIN` to the Vercel
   production URL exactly (with `https://`, no trailing slash). Save; Render redeploys.
2. Open the Vercel URL and ask a question. The bottom bar should show
   "4 free answers left." after the first answer.

## Things to know

- **Spend guard (ADR 0003):** 5 free answers per visitor per 24 h, 100 per day in total.
  At ~$0.0014 per answer on Haiku 5.5 the worst case is ~$0.14/day. Visitors can add
  their own Anthropic key to keep going.
- **Render free plan sleeps** after ~15 minutes without traffic. The first request after
  that takes about a minute, and the in-memory limit counters start from zero again.
- **Vercel preview deployments** have their own URLs, which CORS does not allow; only the
  production URL works against the API.
- **Never commit keys.** They live only in the Render dashboard (and your local `.env`).
- Changing the model: edit `LLM_MODEL` in Render. Re-check the cost note above and the
  daily cap in `apps/api/src/constants.ts` if you move to a pricier model.
