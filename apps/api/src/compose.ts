import { createProviderFromEnv } from "@stackverdict/llm";
import { createUsageLimiter, type RedisConnection } from "@stackverdict/limits";
import { createTools } from "@stackverdict/tools";
import { FREE_ANSWERS_PER_DAY, FREE_ANSWERS_PER_VISITOR, VISITOR_WINDOW_MS } from "./constants.js";
import { createApp } from "./create-app.js";
import { ApiEnv } from "./schemas.js";
import type { ComposedApp } from "./types.js";
import { createNodeVisitorIdResolver, vercelVisitorId } from "./visitor-id.js";

/** Composition root: the only place that reads env. Used by the Vercel entry and the Node server. */
export function composeApp(env: NodeJS.ProcessEnv): ComposedApp {
  const config = ApiEnv.parse(env);
  const onVercel = Boolean(config.VERCEL);
  const redis = redisConnection(config);
  if (onVercel && !redis) {
    throw new Error("Redis is required on Vercel: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN");
  }

  const app = createApp({
    llm: createProviderFromEnv(env),
    createUserProvider: (apiKey) => createProviderFromEnv(env, { apiKey }),
    tools: createTools({ githubToken: config.GITHUB_TOKEN }),
    limiter: createUsageLimiter(
      { perVisitor: FREE_ANSWERS_PER_VISITOR, perDay: FREE_ANSWERS_PER_DAY, windowMs: VISITOR_WINDOW_MS },
      redis,
    ),
    getVisitorId: onVercel ? vercelVisitorId : createNodeVisitorIdResolver(config.TRUST_PROXY),
    webOrigin: config.WEB_ORIGIN,
  });
  return { app, port: config.API_PORT };
}

function redisConnection(config: ApiEnv): RedisConnection | undefined {
  const url = config.UPSTASH_REDIS_REST_URL ?? config.KV_REST_API_URL;
  const token = config.UPSTASH_REDIS_REST_TOKEN ?? config.KV_REST_API_TOKEN;
  return url && token ? { url, token } : undefined;
}
