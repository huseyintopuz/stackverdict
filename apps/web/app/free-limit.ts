import { z } from "zod";
import { DAILY_LIMIT_TEXT, VISITOR_LIMIT_TEXT } from "./constants";

const FreeLimitBody = z.object({
  error: z.literal("free_limit_reached"),
  scope: z.enum(["visitor", "daily"]),
  retryAfterSeconds: z.number(),
});

/** Thrown when the API refuses a free answer (HTTP 429). */
export class FreeLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FreeLimitError";
  }
}

export async function toFreeLimitError(res: Response): Promise<FreeLimitError> {
  const parsed = FreeLimitBody.safeParse(await res.json().catch(() => null));
  if (!parsed.success || parsed.data.scope === "daily") return new FreeLimitError(DAILY_LIMIT_TEXT);
  const hours = Math.max(1, Math.ceil(parsed.data.retryAfterSeconds / 3600));
  return new FreeLimitError(`${VISITOR_LIMIT_TEXT} ~${hours}h.`);
}
