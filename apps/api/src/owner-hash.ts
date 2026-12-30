import { createHash } from "node:crypto";
import { DocumentKey } from "./schemas.js";

/** Hash of a browser's document key, or null when the key is malformed. The key itself is never kept. */
export function toOwnerHash(key: string | undefined): string | null {
  const parsed = DocumentKey.safeParse(key);
  return parsed.success ? createHash("sha256").update(parsed.data).digest("hex") : null;
}
