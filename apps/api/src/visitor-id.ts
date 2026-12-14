import type { Context } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";

type VisitorIdResolver = (c: Context) => string;

/**
 * Vercel overwrites X-Forwarded-For / X-Real-IP with the client's address, so they can
 * be trusted there (https://vercel.com/docs/headers/request-headers).
 */
export const vercelVisitorId: VisitorIdResolver = (c) =>
  c.req.header("x-real-ip") || c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/**
 * Plain Node server. Behind a trusted proxy, the last X-Forwarded-For entry is the address
 * the proxy saw; earlier entries are client-controlled and ignored.
 */
export function createNodeVisitorIdResolver(trustProxy: boolean): VisitorIdResolver {
  return (c) => {
    const forwarded = trustProxy ? c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim() : undefined;
    return forwarded || getConnInfo(c).remote.address || "unknown";
  };
}
