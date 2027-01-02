import { z } from "zod";

/**
 * Mirror of `StreamEvent` in packages/llm/src/types.ts and `FactEvent` in apps/api/src/types.ts and
 * `StepEvent` in packages/agents/src/types.ts (web must not import packages).
 * Change them, plus the SSE route, in the same commit.
 */
export const StreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), delta: z.string() }),
  z.object({
    type: z.literal("tool"),
    id: z.string(),
    name: z.string(),
    status: z.enum(["running", "done", "failed"]),
  }),
  z.object({ type: z.literal("source"), url: z.url({ protocol: /^https?$/ }), title: z.string() }),
  z.object({
    type: z.literal("passage"),
    title: z.string(),
    page: z.number().nullable(),
    quote: z.string().nullable(),
    // Missing while the web app is deployed before the API.
    excerpt: z.string().nullable().default(null),
  }),
  // Any step name is accepted: one this page does not know is shown by its name.
  z.object({
    type: z.literal("step"),
    step: z.string(),
    status: z.enum(["running", "done", "failed"]),
    detail: z.string().nullable(),
  }),
  z.object({ type: z.literal("fact"), id: z.string(), text: z.string(), replacesId: z.string().nullable() }),
  z.object({
    type: z.literal("done"),
    model: z.string(),
    latencyMs: z.number(),
    stopReason: z.string().nullable().optional(),
    usage: z.object({ inputTokens: z.number(), outputTokens: z.number(), webSearches: z.number().default(0) }),
  }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export type StreamEvent = z.infer<typeof StreamEventSchema>;
export type FactEvent = Extract<StreamEvent, { type: "fact" }>;
export type StepEvent = Extract<StreamEvent, { type: "step" }>;
export type DoneEvent = Extract<StreamEvent, { type: "done" }>;

const KNOWN_TYPES: ReadonlySet<string> = new Set(StreamEventSchema.options.map((o) => o.shape.type.value));
const TypedEvent = z.object({ type: z.string() });

/**
 * Returns null for an event type this page does not know: a tab opened before a deploy
 * keeps running the old code against the new API, and the answer itself is still fine.
 */
export function parseStreamEvent(data: string): StreamEvent | null {
  const raw = JSON.parse(data) as unknown;
  const typed = TypedEvent.safeParse(raw);
  if (typed.success && !KNOWN_TYPES.has(typed.data.type)) return null;
  const parsed = StreamEventSchema.safeParse(raw);
  return parsed.success ? parsed.data : { type: "error", message: "Malformed stream event from the API" };
}
