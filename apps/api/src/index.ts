import { serve } from "@hono/node-server";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createApp } from "./app.js";
import { FREE_ANSWERS_PER_DAY, FREE_ANSWERS_PER_VISITOR, VISITOR_WINDOW_MS } from "./constants.js";
import { ApiEnv } from "./schemas.js";
import { UsageLimiter } from "./usage-limiter.js";
import { createVisitorIdResolver } from "./visitor-id.js";

const { API_PORT, WEB_ORIGIN, TRUST_PROXY } = ApiEnv.parse(process.env);

const app = createApp({
  llm: createProviderFromEnv(),
  createUserProvider: (apiKey) => createProviderFromEnv(process.env, { apiKey }),
  limiter: new UsageLimiter({
    perVisitor: FREE_ANSWERS_PER_VISITOR,
    perDay: FREE_ANSWERS_PER_DAY,
    windowMs: VISITOR_WINDOW_MS,
  }),
  getVisitorId: createVisitorIdResolver(TRUST_PROXY),
  webOrigin: WEB_ORIGIN,
});

serve({ fetch: app.fetch, port: API_PORT }, (info) => {
  console.log(`StackVerdict API listening on http://localhost:${info.port}`);
});
