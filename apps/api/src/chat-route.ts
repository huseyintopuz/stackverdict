import type { Handler } from "hono";
import { openAccess } from "./answer-access.js";
import { DOCUMENT_KEY_HEADER, MAX_WEB_SEARCHES_PER_ANSWER } from "./constants.js";
import { findDocumentTool } from "./document-tool.js";
import { buildSystemPrompt } from "./prompts.js";
import { ChatBody } from "./schemas.js";
import { streamAnswer } from "./stream-answer.js";
import type { AppDeps } from "./types.js";

/** POST /chat — streams one answer over SSE (`text` | `tool` | `source` | `passage` | `fact` → `done` | `error`). */
export function createChatHandler(deps: AppDeps): Handler {
  return async (c): Promise<Response> => {
    const parsed = ChatBody.safeParse(await c.req.json().catch((): unknown => null));
    if (!parsed.success) return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
    const documentTool = await findDocumentTool(c.req.header(DOCUMENT_KEY_HEADER), deps.documents);
    const access = await openAccess(c, deps, 1);
    if (access.status === "refused") return access.response;

    const { messages, facts } = parsed.data;
    const input = {
      system: buildSystemPrompt(new Date(), { hasDocuments: Boolean(documentTool), facts }),
      messages,
      tools: documentTool ? [...deps.tools, documentTool] : deps.tools,
      webSearch: { maxUses: MAX_WEB_SEARCHES_PER_ANSWER },
    };
    const answer = (signal: AbortSignal) => access.provider.streamChat({ ...input, signal });
    return streamAnswer(c, answer, { body: parsed.data, access });
  };
}
