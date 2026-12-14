import { serve } from "@hono/node-server";
import { createProviderFromEnv } from "@stackverdict/llm";
import { createApp } from "./app.js";
import { ApiEnv } from "./schemas.js";

const { API_PORT, WEB_ORIGIN } = ApiEnv.parse(process.env);
const app = createApp({ llm: createProviderFromEnv(), webOrigin: WEB_ORIGIN });

serve({ fetch: app.fetch, port: API_PORT }, (info) => {
  console.log(`StackVerdict API listening on http://localhost:${info.port}`);
});
