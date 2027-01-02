"use client";

import { ChatInput } from "./chat-input";
import { ChatMessageList } from "./chat-message-list";
import { DocumentList } from "./document-list";
import { ProjectFactList } from "./project-fact-list";
import { UploadButton } from "./upload-button";
import { UsageNotice } from "./usage-notice";
import { useApiKey } from "./use-api-key";
import { useChatStream } from "./use-chat-stream";
import { useDocuments } from "./use-documents";
import { useProjectFacts } from "./use-project-facts";

export function ChatPanel() {
  const { apiKey, saveKey, clearKey } = useApiKey();
  const { documents, uploading, error, upload, remove } = useDocuments();
  const { facts, saveFact, removeFact } = useProjectFacts();
  const { messages, busy, usage, send, stop } = useChatStream({ apiKey, hasDocuments: documents.length > 0, onFact: saveFact });
  return (
    <>
      <ProjectFactList facts={facts} onRemove={removeFact} />
      <ChatMessageList messages={messages} busy={busy} />
      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-bg">
        <div className="mx-auto max-w-190 px-4 py-3">
          <UsageNotice usage={usage} hasKey={apiKey !== ""} onSaveKey={saveKey} onClearKey={clearKey} />
          <DocumentList documents={documents} uploading={uploading} error={error} onRemove={remove} />
          <ChatInput busy={busy} canSend={!uploading} onSend={(text) => void send(text)} onStop={stop}>
            <UploadButton disabled={uploading !== null} onSelect={(file) => void upload(file)} />
          </ChatInput>
        </div>
      </div>
    </>
  );
}
