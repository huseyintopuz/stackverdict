import { DOCUMENTS_HELP } from "./constants";
import { DocumentItem } from "./document-item";
import { MessageMeta } from "./message-meta";
import type { DocumentsState } from "./use-documents";

type DocumentListProps = Pick<DocumentsState, "documents" | "uploading" | "error"> & {
  onRemove: (id: string) => Promise<void>;
};

/** The visitor's documents and the state of an upload; nothing until there is something to show. */
export function DocumentList({ documents, uploading, error, onRemove }: DocumentListProps) {
  if (!documents.length && !uploading && !error) return null;
  return (
    <div className="mb-2 text-xs text-muted">
      {documents.length > 0 && (
        <ul aria-label="Your documents" className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto">
          {documents.map((document) => (
            <DocumentItem key={document.id} document={document} onRemove={onRemove} />
          ))}
        </ul>
      )}
      <div role="status">
        {uploading && <MessageMeta text={`Reading ${uploading}…`} />}
        {error && <MessageMeta text={error} isError />}
      </div>
      {(documents.length > 0 || uploading) && <MessageMeta text={DOCUMENTS_HELP} />}
    </div>
  );
}
