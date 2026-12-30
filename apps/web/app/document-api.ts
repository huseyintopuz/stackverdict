import { z } from "zod";
import {
  API_URL,
  DOCUMENT_ERROR_TEXT,
  DOCUMENT_KEY_HEADER,
  DOCUMENTS_UNAVAILABLE_TEXT,
  FILE_EMPTY_TEXT,
  FILE_TOO_LARGE_TEXT,
  MAX_UPLOAD_BYTES,
  UPLOAD_DAILY_LIMIT_TEXT,
  UPLOAD_TIMEOUT_MS,
  UPLOAD_VISITOR_LIMIT_TEXT,
} from "./constants";
import type { DocumentView } from "./types";

const DocumentSchema = z.object({ id: z.string(), title: z.string() });
const ErrorBody = z.object({ error: z.string(), message: z.string().optional(), scope: z.string().optional() });

export async function listDocuments(key: string, signal: AbortSignal): Promise<DocumentView[]> {
  const res = await request("", key, { signal });
  return z.array(DocumentSchema).parse(await res.json());
}

/** Throws an Error whose message can be shown to the visitor. */
export async function uploadDocument(file: File, key: string): Promise<DocumentView> {
  const body = new FormData();
  body.append("file", file);
  const res = await request("", key, { method: "POST", body, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) });
  return DocumentSchema.parse(await res.json());
}

/** An already deleted or expired document counts as deleted. */
export async function deleteDocument(id: string, key: string): Promise<void> {
  await request(`/${encodeURIComponent(id)}`, key, { method: "DELETE" }, [404]);
}

/** Checked before sending: the host refuses larger requests with an answer the page cannot read. */
export function findFileProblem({ size }: Pick<File, "size">): string | null {
  if (size === 0) return FILE_EMPTY_TEXT;
  return size > MAX_UPLOAD_BYTES ? FILE_TOO_LARGE_TEXT : null;
}

async function request(path: string, key: string, init: RequestInit, accepted: number[] = []): Promise<Response> {
  const res = await fetch(`${API_URL}/documents${path}`, { ...init, headers: { [DOCUMENT_KEY_HEADER]: key } }).catch(() => {
    throw new Error(DOCUMENT_ERROR_TEXT);
  });
  if (!res.ok && !accepted.includes(res.status)) throw new Error(await readErrorText(res));
  return res;
}

async function readErrorText(res: Response): Promise<string> {
  const parsed = ErrorBody.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return DOCUMENT_ERROR_TEXT;
  const { error, message, scope } = parsed.data;
  if (error === "documents_unavailable") return DOCUMENTS_UNAVAILABLE_TEXT;
  if (error === "upload_limit_reached") return scope === "daily" ? UPLOAD_DAILY_LIMIT_TEXT : UPLOAD_VISITOR_LIMIT_TEXT;
  return message ?? DOCUMENT_ERROR_TEXT;
}
