import { createDb, createDocumentStore, EMBEDDING_DIMENSIONS } from "@stackverdict/db";
import { createEmbedder } from "@stackverdict/documents";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createUsageLimiter, type RedisConnection } from "@stackverdict/limits";
import { createTools } from "@stackverdict/tools";
import {
  FREE_ANSWERS_PER_DAY,
  FREE_ANSWERS_PER_VISITOR,
  UPLOADS_PER_DAY,
  UPLOADS_PER_VISITOR,
  VISITOR_WINDOW_MS,
} from "./constants.js";
import { createApp } from "./create-app.js";
import { ApiEnv } from "./schemas.js";
import type { ComposedApp, DocumentDeps } from "./types.js";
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
      "answers",
      { perVisitor: FREE_ANSWERS_PER_VISITOR, perDay: FREE_ANSWERS_PER_DAY, windowMs: VISITOR_WINDOW_MS },
      redis,
    ),
    getVisitorId: onVercel ? vercelVisitorId : createNodeVisitorIdResolver(config.TRUST_PROXY),
    webOrigin: config.WEB_ORIGIN,
    documents: composeDocuments(config, redis),
  });
  return { app, port: config.API_PORT };
}

/** Undefined when uploads cannot work: no database, or on Vercel no embedding key. */
function composeDocuments(config: ApiEnv, redis: RedisConnection | undefined): DocumentDeps | undefined {
  const { DATABASE_URL: databaseUrl, VOYAGE_API_KEY: voyageApiKey, VERCEL: vercel } = config;
  if (!databaseUrl || (vercel && !voyageApiKey)) return undefined;
  return {
    store: createDocumentStore(createDb(databaseUrl)),
    embedder: createEmbedder({ dimensions: EMBEDDING_DIMENSIONS, voyageApiKey }),
    limiter: createUsageLimiter(
      "uploads",
      { perVisitor: UPLOADS_PER_VISITOR, perDay: UPLOADS_PER_DAY, windowMs: VISITOR_WINDOW_MS },
      redis,
    ),
  };
}

function redisConnection(config: ApiEnv): RedisConnection | undefined {
  const url = config.UPSTASH_REDIS_REST_URL ?? config.KV_REST_API_URL;
  const token = config.UPSTASH_REDIS_REST_TOKEN ?? config.KV_REST_API_TOKEN;
  return url && token ? { url, token } : undefined;
}
