import { Hono } from "hono";
import { cors } from "hono/cors";
import { createAdrHandler } from "./adr-route.js";
import { createChatHandler } from "./chat-route.js";
import { DOCUMENT_KEY_HEADER, REMAINING_HEADER, USER_KEY_HEADER } from "./constants.js";
import { createDocumentRoutes } from "./document-routes.js";
import { toErrorResponse } from "./error-response.js";
import type { AppDeps } from "./types.js";

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  const answerCors = cors({
    origin: deps.webOrigin,
    allowHeaders: ["Content-Type", USER_KEY_HEADER, DOCUMENT_KEY_HEADER],
    exposeHeaders: [REMAINING_HEADER],
  });
  app.use("/chat", answerCors);
  app.use("/adr", answerCors);
  app.use("/documents/*", cors({ origin: deps.webOrigin, allowHeaders: ["Content-Type", DOCUMENT_KEY_HEADER] }));

  app.onError(toErrorResponse);

  app.get("/health", (c) => c.json({ ok: true, provider: deps.llm.name }));

  app.post("/chat", createChatHandler(deps));
  app.post("/adr", createAdrHandler(deps));
  app.route("/documents", createDocumentRoutes(deps));

  return app;
}
