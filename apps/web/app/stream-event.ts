import { z } from "zod";

/**
 * Mirror of `StreamEvent` in packages/llm/src/types.ts (web must not import packages).
 * Change both, plus the SSE route, in the same commit.
 */
export const StreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), delta: z.string() }),
  z.object({
    type: z.literal("tool"),
    id: z.string(),
    name: z.string(),
    status: z.enum(["running", "done", "failed"]),
  }),
  z.object({
    type: z.literal("done"),
    model: z.string(),
    latencyMs: z.number(),
    stopReason: z.string().nullable().optional(),
    usage: z.object({ inputTokens: z.number(), outputTokens: z.number() }),
  }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export type StreamEvent = z.infer<typeof StreamEventSchema>;
export type DoneEvent = Extract<StreamEvent, { type: "done" }>;

export function parseStreamEvent(data: string): StreamEvent {
  const parsed = StreamEventSchema.safeParse(JSON.parse(data) as unknown);
  return parsed.success ? parsed.data : { type: "error", message: "Malformed stream event from the API" };
}
