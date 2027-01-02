import type { Handler } from "hono";
import { runAdrWorkflow } from "@stackverdict/agents";
import { openAccess } from "./answer-access.js";
import { ADR_ANSWER_COST, DOCUMENT_KEY_HEADER, MAX_WEB_SEARCHES_PER_ANSWER } from "./constants.js";
import { findDocumentTool } from "./document-tool.js";
import { ChatBody } from "./schemas.js";
import { streamAnswer } from "./stream-answer.js";
import type { AppDeps } from "./types.js";

/**
 * POST /adr — same body as /chat. Streams the workflow over SSE (`step` | `tool` | `passage` | `text` | `fact`
 * → `done` | `error`); the text is the ADR, with its links already in it (ADR 0008).
 */
export function createAdrHandler(deps: AppDeps): Handler {
  return async (c): Promise<Response> => {
    const parsed = ChatBody.safeParse(await c.req.json().catch((): unknown => null));
    if (!parsed.success) return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
    const documentTool = await findDocumentTool(c.req.header(DOCUMENT_KEY_HEADER), deps.documents);
    const access = await openAccess(c, deps, ADR_ANSWER_COST);
    if (access.status === "refused") return access.response;

    const { messages, facts = [] } = parsed.data;
    const input = {
      messages,
      facts: facts.map(({ text }) => text),
      tools: documentTool ? [...deps.tools, documentTool] : deps.tools,
      webSearch: { maxUses: MAX_WEB_SEARCHES_PER_ANSWER },
    };
    const write = (signal: AbortSignal) => runAdrWorkflow(access.provider, { ...input, signal });
    return streamAnswer(c, write, { body: parsed.data, access });
  };
}
