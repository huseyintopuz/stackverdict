import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import type { LLMProvider } from "@stackverdict/llm";

const SYSTEM_PROMPT = `You are StackVerdict, a research assistant for software engineering decisions.
Answer with trade-offs, not hype. If you are not sure a fact is current, say so explicitly.
Never invent version numbers, benchmarks or license terms.`;

const ChatBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(20_000) }))
    .min(1)
    .max(50),
});

export function createApp(deps: { llm: LLMProvider; webOrigin: string }) {
  const app = new Hono();

  app.use("/chat", cors({ origin: deps.webOrigin }));

  app.get("/health", (c) => c.json({ ok: true, provider: deps.llm.name }));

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

      for await (const event of deps.llm.streamChat({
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
