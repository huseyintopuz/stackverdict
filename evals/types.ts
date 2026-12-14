import { z } from "zod";

export const Question = z.object({
  id: z.string(),
  category: z.string(),
  question: z.string(),
  context: z.record(z.string(), z.unknown()).optional(),
  must_cover: z.array(z.string()),
  must_cite: z.array(z.string()),
  red_flags: z.array(z.string()),
  verified: z.boolean(),
});
export type Question = z.infer<typeof Question>;
