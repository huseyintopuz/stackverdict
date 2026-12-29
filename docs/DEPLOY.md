# Deploy

Both apps run on **Vercel** as two projects from this one repo; the free-answer
counters live in **Upstash Redis** (ADR 0004). No database is needed until v0.3.
Order matters: the API URL goes into the web project, and the web URL goes back into
the API's CORS setting.

## 1. API project on Vercel

1. Sign in to [Vercel](https://vercel.com) with GitHub → **Add New → Project** → this repo.
2. Name it e.g. `stackverdict-api` and set **Root Directory** to `apps/api`.
   `apps/api/vercel.json` pins the **Hono** framework (entry `src/index.ts`) and builds the
   workspace packages the API needs (`@stackverdict/llm`, `@stackverdict/limits`, `@stackverdict/tools`) first.
   If a build fails with `No Output Directory named "public"`, the project is on the
   "Other" preset: make sure that file is on `main` and redeploy.
3. Add the environment variables:

   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your Anthropic key |
   | `LLM_MODEL` | `claude-haiku-5-5` |
   | `WEB_ORIGIN` | a placeholder for now, e.g. `https://example.com` (set in step 4) |
   | `GITHUB_TOKEN` | fine-grained token, *Public repositories* only, no extra permissions |

4. **Add Redis:** in the project → **Storage** (or the Vercel Marketplace) → **Upstash →
   Redis**, create a free database and connect it to this project. Vercel adds the
   connection variables (`UPSTASH_REDIS_REST_URL` / `_TOKEN` or `KV_REST_API_URL` /
   `_TOKEN` — both are accepted). If you create the database on upstash.com instead,
   copy its REST URL and token into `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
5. Deploy, then open `https://<api-project>.vercel.app/health`. It should return
   `{"ok":true,"provider":"anthropic"}`. Without Redis the API refuses to start on
   purpose (so the free-answer limit can never silently stop working).

## 2. Web project on Vercel

1. **Add New → Project** → the same repo again. Name it e.g. `stackverdict`.
2. Set **Root Directory** to `apps/web`.
3. Add `NEXT_PUBLIC_API_URL` = `https://<api-project>.vercel.app` (no trailing slash).
4. Deploy and note the production URL, e.g. `https://stackverdict.vercel.app`.

`NEXT_PUBLIC_*` values are built into the page, so after changing one, **redeploy**
(Deployments → latest → Redeploy) — saving it is not enough.

## 3. Connect them

1. In the API project → **Settings → Environment Variables**, set `WEB_ORIGIN` to the web
   production URL exactly (with `https://`, no trailing slash), then redeploy the API.
2. Open the web URL and ask a question. After the first answer the bottom bar should show
   "4 free answers left."

## Things to know

- **Spend guard (ADR 0003, 0004, 0005):** 5 free answers per visitor per 24 h, 20 per UTC day.
  Each answer may make 2 web searches at $0.01 each, so searches cost at most $0.40/day
  on top of the tokens (well under a cent per answer on Haiku 5.5). Visitors can add
  their own Anthropic key to keep going.
- **Preview deployments** have their own URLs, which CORS does not allow; only the web
  production URL works against the API.
- **Both projects redeploy on every push to `main`.** In each project you can limit this
  under Settings → Git → Ignored Build Step if you want.
- **Never commit keys.** They live only in Vercel's environment variables (and your local
  `.env`).
- Changing the model: edit `LLM_MODEL` in the API project. Re-check the cost note above
  and the daily cap in `apps/api/src/constants.ts` if you move to a pricier model.
- **Local dev** needs no Redis: without `UPSTASH_REDIS_REST_*` the API counts in memory.
