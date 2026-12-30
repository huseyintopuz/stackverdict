import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeReply {
  stopReason: string;
  blocks: FakeBlock[];
  /** Sends the first events, then never finishes. */
  hangs?: boolean;
}

export type FakeBlock =
  | { text: string; citeUrls?: string[]; citePassages?: { id: string; quote: string }[] }
  | { searchId: string }
  /** `ok: false` is a search that failed. */
  | { searchResultFor: string; ok: boolean; urls?: string[] }
  | { toolId: string; toolName: string; input: unknown };

export interface FakeAnthropic {
  url: string;
  /** Parsed request bodies, in order. */
  requests: Record<string, unknown>[];
  close: () => void;
}

/** Local stand-in for the Messages API: answers request N with `replies[N]` (the last one repeats). */
export async function startFakeAnthropic(replies: FakeReply[]): Promise<FakeAnthropic> {
  const requests: Record<string, unknown>[] = [];
  const server: Server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => {
      const reply = replies[Math.min(requests.length, replies.length - 1)];
      requests.push(JSON.parse(body) as Record<string, unknown>);
      res.writeHead(200, { "content-type": "text/event-stream" });
      const events = reply ? toEvents(reply) : [];
      for (const event of reply?.hangs ? events.slice(0, -2) : events) {
        res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      }
      if (!reply?.hangs) res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

/** Every reply reports 10 input and 5 output tokens. */
function toEvents({ stopReason, blocks }: FakeReply): { type: string; [key: string]: unknown }[] {
  const message = { id: "msg_1", type: "message", role: "assistant", model: "fake", content: [], stop_reason: null, stop_sequence: null };
  return [
    { type: "message_start", message: { ...message, usage: { input_tokens: 10, output_tokens: 0 } } },
    ...blocks.flatMap((block, index) => [
      { type: "content_block_start", index, content_block: startOf(block) },
      ...deltasOf(block).map((delta) => ({ type: "content_block_delta", index, delta })),
      { type: "content_block_stop", index },
    ]),
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 5, server_tool_use: { web_search_requests: countSearches(blocks) } } },
    { type: "message_stop" },
  ];
}

function startOf(block: FakeBlock): unknown {
  if ("text" in block) return { type: "text", text: "" };
  if ("searchId" in block) return { type: "server_tool_use", id: block.searchId, name: "web_search", input: {} };
  if ("searchResultFor" in block) {
    const pages = (block.urls ?? []).map((url) => ({ type: "web_search_result", url, title: `Title of ${url}`, encrypted_content: "x" }));
    const content = block.ok ? pages : { type: "web_search_tool_result_error", error_code: "unavailable" };
    return { type: "web_search_tool_result", tool_use_id: block.searchResultFor, content };
  }
  return { type: "tool_use", id: block.toolId, name: block.toolName, input: {} };
}

function deltasOf(block: FakeBlock): unknown[] {
  if ("searchId" in block) return [{ type: "input_json_delta", partial_json: '{"query":"q"}' }];
  if ("searchResultFor" in block) return [];
  if ("toolId" in block) return [{ type: "input_json_delta", partial_json: JSON.stringify(block.input) }];
  const citations = (block.citeUrls ?? []).map((url) => ({
    type: "citations_delta",
    citation: { type: "web_search_result_location", url, title: `Title of ${url}`, cited_text: "", encrypted_index: "x" },
  }));
  const passages = (block.citePassages ?? []).map(({ id, quote }) => ({
    type: "citations_delta",
    citation: { type: "search_result_location", source: id, title: "t", cited_text: quote, search_result_index: 0, start_block_index: 0, end_block_index: 1 },
  }));
  return [{ type: "text_delta", text: block.text }, ...citations, ...passages];
}

function countSearches(blocks: FakeBlock[]): number {
  return blocks.filter((block) => "searchResultFor" in block && block.ok).length;
}
