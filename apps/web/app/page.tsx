"use client";

import { useRef, useState, type FormEvent } from "react";
import { readSSE } from "./sse";

type Msg = { role: "user" | "assistant"; content: string; meta?: string; error?: string };

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const patchLast = (fn: (m: Msg) => Msg) =>
    setMessages((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1]!)]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;

    const history: Msg[] = [...messages, { role: "user", content: text }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);

    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Skip failed/empty turns (e.g. an assistant reply that errored) — the API rejects empty content.
          messages: history
            .filter((m) => m.content.trim() && !m.error)
            .map(({ role, content }) => ({ role, content })),
        }),
        signal: abort.signal,
      });
      if (!res.ok || !res.body) throw new Error(`API error ${res.status}`);

      for await (const { event, data } of readSSE(res.body)) {
        const payload = JSON.parse(data);
        if (event === "text") patchLast((m) => ({ ...m, content: m.content + payload.delta }));
        if (event === "done")
          patchLast((m) => ({
            ...m,
            meta: `${payload.model} · ${payload.usage.inputTokens}→${payload.usage.outputTokens} tokens · ${(payload.latencyMs / 1000).toFixed(1)}s`,
          }));
        if (event === "error") patchLast((m) => ({ ...m, error: payload.message }));
      }
    } catch (err) {
      if (!abort.signal.aborted) patchLast((m) => ({ ...m, error: String(err) }));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  return (
    <main>
      <h1>StackVerdict</h1>
      <p className="sub">Ask a technical decision. Week 1: streaming chat — tools, RAG and agents come next.</p>

      {messages.map((m, i) => (
        <div className="msg" key={i}>
          <div className="role">{m.role}</div>
          {m.content || (busy && i === messages.length - 1 ? "…" : "")}
          {m.error && <div className="meta error">{m.error}</div>}
          {m.meta && <div className="meta">{m.meta}</div>}
        </div>
      ))}

      <form onSubmit={send}>
        <div className="bar">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="e.g. SignalR or Socket.io for a Next.js + ASP.NET chat?"
          />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()}>Stop</button>
          ) : (
            <button type="submit" disabled={!input.trim()}>Ask</button>
          )}
        </div>
      </form>
    </main>
  );
}
