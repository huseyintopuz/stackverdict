import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { SYSTEM_PROMPT } from "./prompts.js";
import { ChatBody } from "./schemas.js";
import type { AppDeps } from "./types.js";

export function createApp({ llm, webOrigin }: AppDeps): Hono {
  const app = new Hono();

  app.use("/chat", cors({ origin: webOrigin }));

  app.get("/health", (c) => c.json({ ok: true, provider: llm.name }));

  /**
   * Week 1: streaming chat over SSE.
   * Events: `text` (delta), `done` (usage + latency), `error`.
   */
  app.post("/chat", async (c) => {
    const parsed = ChatBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);

    return streamSSE(c, async (stream) => {
      const abort = new AbortController();
      stream.onAbort(() => abort.abort());

      for await (const event of llm.streamChat({
        system: SYSTEM_PROMPT,
        messages: parsed.data.messages,
        signal: abort.signal,
      })) {
        await stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
      }
    });
  });

  return app;
}
