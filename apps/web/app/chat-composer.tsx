import { ChatInput } from "./chat-input";
import { ADR_ANSWER_COST } from "./constants";
import { DocumentList } from "./document-list";
import { UploadButton } from "./upload-button";
import { UsageNotice } from "./usage-notice";
import type { ApiKeyState } from "./use-api-key";
import type { ChatStream } from "./use-chat-stream";
import type { DocumentsState } from "./use-documents";

interface ChatComposerProps {
  keys: ApiKeyState;
  files: DocumentsState;
  stream: Pick<ChatStream, "busy" | "usage" | "send" | "stop">;
}

/** The bar at the bottom: free answers, documents and the question box. */
export function ChatComposer({ keys, files, stream }: ChatComposerProps) {
  const { apiKey, saveKey, clearKey } = keys;
  const { documents, uploading, error, upload, remove } = files;
  const { busy, usage, send, stop } = stream;
  const canWriteAdr = apiKey !== "" || usage.remaining === null || usage.remaining >= ADR_ANSWER_COST;
  return (
    <div className="fixed inset-x-0 bottom-0 border-t border-border bg-bg md:left-72">
      <div className="mx-auto max-w-190 px-4 py-3">
        <UsageNotice usage={usage} hasKey={apiKey !== ""} onSaveKey={saveKey} onClearKey={clearKey} />
        <DocumentList documents={documents} uploading={uploading} error={error} onRemove={remove} />
        <ChatInput
          busy={busy}
          canSend={!uploading}
          canWriteAdr={canWriteAdr}
          onSend={(text, kind) => void send(text, kind)}
          onStop={stop}
        >
          <UploadButton disabled={uploading !== null} onSelect={(file) => void upload(file)} />
        </ChatInput>
      </div>
    </div>
  );
}
