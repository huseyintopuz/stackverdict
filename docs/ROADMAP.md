# Roadmap

Each week ends with: a working deploy, an eval run (score · cost · latency), a short demo, a tagged release.

| Week | Release | Layer | Done when |
|---|---|---|---|
| 1 | v0.1 | Streaming chat (raw SDK, SSE) | UI streams answers; baseline eval run recorded |
| 2 | v0.2 | Tool calling: web search, npm + GitHub stats | Answers cite live URLs |
| 3 | v0.3 | RAG: upload PDFs/docs → pgvector | Answers cite uploaded chunks |
| 4 | v0.4 | Memory: project stack + constraints | Second question reuses first conversation's context |
| 5 | v0.5 | LangGraph.js workflow: plan → research → compare → ADR | Agent steps stream live in the UI |
| 6–7 | v0.6 | Evals: LLM judge, red-flag + citation checks, CI gate | Score per run in `eval_results`; PR fails on regression |
| 8–9 | v1.0 | Multi-agent: parallel researchers + verifier | Published single- vs multi-agent comparison |
