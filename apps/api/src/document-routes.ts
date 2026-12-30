import { createHash } from "node:crypto";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import { DocumentError } from "@stackverdict/documents";
import { DOCUMENT_KEY_HEADER, MAX_UPLOAD_BYTES, UPLOAD_OVERHEAD_BYTES } from "./constants.js";
import { DocumentId, DocumentKey } from "./schemas.js";
import type { AppDeps, DocumentDeps } from "./types.js";
import { uploadDocument } from "./upload-document.js";

interface DocumentEnv {
  Variables: { ownerHash: string };
}

/** POST, GET and DELETE for the caller's own documents, identified by the X-Document-Key header. */
export function createDocumentRoutes({ documents, getVisitorId }: Pick<AppDeps, "documents" | "getVisitorId">): Hono<DocumentEnv> {
  const routes = new Hono<DocumentEnv>();
  if (!documents) return routes.all("*", (c) => c.json({ error: "documents_unavailable" }, 503));
  const { store } = documents;

  routes.use(requireOwner);
  routes.get("/", async (c) => c.json(await store.list(c.var.ownerHash)));
  routes.post("/", bodyLimit({ maxSize: MAX_UPLOAD_BYTES + UPLOAD_OVERHEAD_BYTES, onError: tooLarge }), (c) =>
    handleUpload(c, documents, getVisitorId(c)),
  );
  routes.delete("/:id", async (c) => {
    const id = DocumentId.safeParse(c.req.param("id"));
    const removed = id.success && (await store.remove(c.var.ownerHash, id.data));
    return removed ? c.body(null, 204) : c.json({ error: "not_found" }, 404);
  });
  return routes;
}

/** The secret stays in the browser; from here on only its hash is used. */
const requireOwner = createMiddleware<DocumentEnv>(async (c, next) => {
  const key = DocumentKey.safeParse(c.req.header(DOCUMENT_KEY_HEADER));
  if (!key.success) return c.json({ error: "invalid_document_key" }, 400);
  c.set("ownerHash", createHash("sha256").update(key.data).digest("hex"));
  return next();
});

async function handleUpload(c: Context<DocumentEnv>, deps: DocumentDeps, visitorId: string): Promise<Response> {
  const form = await c.req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return c.json({ error: "invalid_body", message: "Send one file in the field \"file\"." }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return tooLarge(c);

  const quota = await deps.limiter.reserve(visitorId);
  if (quota.status === "limited") {
    c.header("Retry-After", String(quota.retryAfterSeconds));
    return c.json({ error: "upload_limit_reached", scope: quota.scope, retryAfterSeconds: quota.retryAfterSeconds }, 429);
  }
  try {
    const upload = { ownerHash: c.var.ownerHash, fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
    return c.json(await uploadDocument(deps, upload, c.req.raw.signal), 201);
  } catch (err) {
    // A file we cannot use still counts, because reading it already cost server time.
    if (!(err instanceof DocumentError)) await quota.release();
    throw err;
  }
}

function tooLarge(c: Context): Response {
  return c.json({ error: "file_too_large", message: `The file is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.` }, 413);
}
