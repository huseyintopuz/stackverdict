import { Hono } from "hono";
import { cors } from "hono/cors";
import { createChatHandler } from "./chat-route.js";
import { REMAINING_HEADER, USER_KEY_HEADER } from "./constants.js";
import type { AppDeps } from "./types.js";

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.use(
    "/chat",
    cors({ origin: deps.webOrigin, allowHeaders: ["Content-Type", USER_KEY_HEADER], exposeHeaders: [REMAINING_HEADER] }),
  );

  app.get("/health", (c) => c.json({ ok: true, provider: deps.llm.name }));

  app.post("/chat", createChatHandler(deps));

  return app;
}
