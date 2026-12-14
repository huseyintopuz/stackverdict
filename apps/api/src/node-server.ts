/** Local / plain-Node entry (`pnpm dev`, `pnpm start`). Production runs on Vercel via index.ts. */
import { serve } from "@hono/node-server";
import { composeApp } from "./compose.js";

const { app, port } = composeApp(process.env);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`StackVerdict API listening on http://localhost:${info.port}`);
});
