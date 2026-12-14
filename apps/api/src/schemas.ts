import { z } from "zod";

export const MAX_MESSAGE_CHARS = 20_000;
export const MAX_MESSAGES = 50;

export const ChatBody = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(MAX_MESSAGE_CHARS) }))
    .min(1)
    .max(MAX_MESSAGES),
});

export type ChatBody = z.infer<typeof ChatBody>;

/** Env read by the composition root (index.ts). Defaults live here only. */
export const ApiEnv = z.object({
  API_PORT: z.coerce.number().int().positive().default(8787),
  WEB_ORIGIN: z.url().default("http://localhost:3000"),
});
