import { z } from "zod";
import { ADR_LIMIT_TEXT, DAILY_LIMIT_TEXT, VISITOR_LIMIT_TEXT } from "./constants";

const FreeLimitBody = z.object({
  error: z.literal("free_limit_reached"),
  scope: z.enum(["visitor", "daily"]),
  retryAfterSeconds: z.number(),
  /** Above 0 when an ADR needs more than what is left. Missing while the web app is deployed before the API. */
  remaining: z.number().default(0),
});

/** Thrown when the API refuses a free answer (HTTP 429). `remaining` answers can still be used. */
export class FreeLimitError extends Error {
  constructor(
    message: string,
    readonly remaining = 0,
  ) {
    super(message);
    this.name = "FreeLimitError";
  }
}

export async function toFreeLimitError(res: Response): Promise<FreeLimitError> {
  const parsed = FreeLimitBody.safeParse(await res.json().catch(() => null));
  if (!parsed.success || parsed.data.scope === "daily") return new FreeLimitError(DAILY_LIMIT_TEXT);
  const { remaining, retryAfterSeconds } = parsed.data;
  const hours = Math.max(1, Math.ceil(retryAfterSeconds / 3600));
  return new FreeLimitError(`${remaining ? ADR_LIMIT_TEXT : VISITOR_LIMIT_TEXT} ~${hours}h.`, remaining);
}
