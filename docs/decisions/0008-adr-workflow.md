# ADR 0008 — A LangGraph.js workflow that writes ADRs

- Status: accepted
- Date: 2027-01-02

## Context

One chat answer does everything at once: it picks the options, looks things up, compares and writes. v0.5
splits this into steps whose progress the user can watch, and ends with an ADR they can keep. ADR 0001
chose LangGraph.js for this and no framework before it.

The chat already showed what can go wrong: models name links they never opened, and a page URL looks
equally convincing whether it is real or not.

## Decision

- **Four steps in a fixed order:** plan → research → compare → write. Each is one call to
  `LLMProvider.streamChat()` with its own short prompt. Only the research step gets tools.
- **LangGraph.js runs the steps,** in a new package, `@stackverdict/agents`. It holds the state, the order
  and the event stream. LangChain's own model and tool classes are not used, so the provider seam, the
  visitor keys and the mock provider keep working. `@langchain/*` is imported only in this package.
  A fixed chain does not need a framework; it is adopted now because v1.0 adds parallel researchers and a
  verifier that can send work back.
- **`@stackverdict/agents` imports the types of `@stackverdict/llm`.** It is the one package that
  depends on another: it is the layer between the API and the provider.
- **The model cites numbers, and code writes the links.** Pages that a tool or a search really returned
  become `[S1]`, `[S2]`, …; the later steps see only these. While the ADR is written, known numbers turn
  into links and a source list is added at the end. Every other link, URL or number is removed.
- **Facts that change need a source; engineering knowledge does not.** Versions, prices, licenses and support
  come only from the research. How the options work may come from the model. The first version allowed only
  looked-up facts, and its ADRs missed points that the plain chat answer made.
- **The ADR is a separate action.** The normal chat stays as it is: most questions do not need four steps.
- **One ADR counts as two free answers.** It has the same cap of 2 web searches as a chat answer, and those
  are most of the cost. Both are reserved together or not at all, from the same counters, so the daily cap
  on the bill (ADR 0005) does not change. They are given back only if the run fails before its first step is
  done.
- **Nothing is stored.** A run lives inside one request, without a checkpointer. LangSmith tracing would
  send questions to a third party, so it is not configured.

## Consequences

- An ADR takes four requests instead of one, so it is slower and costs more than a chat answer. Whether it
  is also better is measured against the single answer before v0.5 is released.
- A link proves that the page was found, not that it supports the sentence. Checking that is the
  verifier's job (v1.0).
- If the plan is not valid JSON, the run goes on with the user's question as the plan. Any other failed
  step ends the run with an `error` event.
- A run is stopped after 240 seconds, below Vercel's limit of 300 seconds per request.
- The package adds about 20 dependencies to the API.
