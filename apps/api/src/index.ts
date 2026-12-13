import { serve } from "@hono/node-server";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createApp } from "./app.js";

const port = Number(process.env.API_PORT ?? 8787);
const app = createApp({
  llm: createProviderFromEnv(),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
});

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`StackVerdict API listening on http://localhost:${info.port}`);
});
