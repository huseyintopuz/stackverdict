import { DOCUMENT_KEY_STORAGE_KEY } from "./constants";

const KEY_FORMAT = /^[0-9a-f]{64}$/;

/** The secret that makes documents belong to this browser; null until the first upload. */
export function readDocumentKey(): string | null {
  const key = localStorage.getItem(DOCUMENT_KEY_STORAGE_KEY);
  return key && KEY_FORMAT.test(key) ? key : null;
}

/** In localStorage, not sessionStorage: documents last 24 hours, longer than a tab. */
export function ensureDocumentKey(): string {
  const existing = readDocumentKey();
  if (existing) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(DOCUMENT_KEY_STORAGE_KEY, key);
  return key;
}
