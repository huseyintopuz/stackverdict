import { useCallback, useEffect, useState } from "react";
import { DOCUMENT_ERROR_TEXT, DOCUMENTS_LOAD_ERROR_TEXT } from "./constants";
import { deleteDocument, findFileProblem, listDocuments, uploadDocument } from "./document-api";
import { ensureDocumentKey, readDocumentKey } from "./document-key";
import type { DocumentView } from "./types";

export interface DocumentsState {
  documents: DocumentView[];
  /** Name of the file being uploaded. */
  uploading: string | null;
  error: string | null;
  upload: (file: File) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

/** The documents this browser uploaded. */
export function useDocuments(): DocumentsState {
  const [documents, setDocuments] = useState<DocumentView[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const key = readDocumentKey();
    if (!key) return;
    const abort = new AbortController();
    listDocuments(key, abort.signal)
      .then((loaded) => setDocuments((prev) => mergeDocuments(prev, loaded)))
      .catch(() => {
        if (!abort.signal.aborted) setError(DOCUMENTS_LOAD_ERROR_TEXT);
      });
    return () => abort.abort();
  }, []);

  const upload = useCallback(async (file: File) => {
    const problem = findFileProblem(file);
    setError(problem);
    if (problem) return;
    setUploading(file.name);
    try {
      const added = await uploadDocument(file, ensureDocumentKey());
      setDocuments((prev) => mergeDocuments([added], prev));
    } catch (err) {
      setError(toText(err));
    } finally {
      setUploading(null);
    }
  }, []);

  const remove = useCallback(async (id: string) => {
    setError(null);
    try {
      await deleteDocument(id, ensureDocumentKey());
      setDocuments((prev) => prev.filter((document) => document.id !== id));
    } catch (err) {
      setError(toText(err));
    }
  }, []);

  return { documents, uploading, error, upload, remove };
}

/** The first list wins the order; a document in both is kept once. */
function mergeDocuments(first: DocumentView[], second: DocumentView[]): DocumentView[] {
  const known = new Set(first.map(({ id }) => id));
  return [...first, ...second.filter(({ id }) => !known.has(id))];
}

function toText(err: unknown): string {
  return err instanceof Error ? err.message : DOCUMENT_ERROR_TEXT;
}
