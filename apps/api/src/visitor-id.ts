import type { Context } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";

/**
 * Client IP for rate limiting. Behind a trusted proxy, the last X-Forwarded-For entry is
 * the address the proxy saw; earlier entries are client-controlled and ignored.
 */
export function createVisitorIdResolver(trustProxy: boolean): (c: Context) => string {
  return (c) => {
    const forwarded = trustProxy ? c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim() : undefined;
    return forwarded || getConnInfo(c).remote.address || "unknown";
  };
}
