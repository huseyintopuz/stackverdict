import type { Context } from "hono";
import { DocumentError, EmbeddingError } from "@stackverdict/documents";

/** Turns known failures into a status and code; anything else is a plain 500. */
export function toErrorResponse(err: Error, c: Context): Response {
  if (err instanceof DocumentError) return c.json({ error: err.code, message: err.message }, 422);
  if (err instanceof EmbeddingError && err.isBusy) {
    c.header("Retry-After", "60");
    return c.json({ error: "embedding_busy", message: "Too many uploads right now. Try again in a minute." }, 503);
  }
  // Only the name: database errors carry their parameters, which can be a visitor's document.
  console.error(`${c.req.method} ${c.req.path} failed: ${err.name}`, errorCode(err));
  return c.json({ error: "internal_error", message: "Something went wrong. Please try again." }, 500);
}

/** `cause` is spelled out because Vercel type-checks this file with an older `Error` type. */
function errorCode({ message, cause }: { message: string; cause?: unknown }): string {
  if (typeof cause === "object" && cause !== null && "code" in cause) return String(cause.code);
  return cause === undefined ? message : "";
}
