# ADR 0006 — Answers from uploaded documents: Voyage embeddings and Neon

- Status: accepted
- Date: 2026-12-30

## Context

v0.3 is done when answers cite chunks of an uploaded document. That needs an embedding
model, a hosted Postgres and rules for strangers' files on a public demo. Anthropic has no
embedding model of its own. The budget is a one-time $5 Claude credit, so everything else
has to fit a free plan without a card.

## Decision

- **Embeddings: Voyage AI `voyage-4-lite`, 1024 dimensions** (the model's default). Most
  Voyage models include 200 million free tokens. `EMBEDDING_DIMENSIONS` goes from 1536 to
  1024; the `chunks` table has never held data, so nothing is re-embedded.
- **Database: Neon** (free plan, pgvector included), the same Postgres + pgvector as in
  local development (ADR 0001). When its storage is full, writes fail instead of costing money.
- **Search is a tool** next to npm and GitHub, offered only when the visitor has documents.
  Results go to the model as Anthropic `search_result` blocks, so citations point at a
  passage we stored, with its page number.
- **`StreamEvent` gains `passage`** (title, page, quote) for cited document pages. An older
  web page skips it, as it does every unknown event.
- **`passage` also has `excerpt`** (added 2026-12-30). The model does not always send a citation. When
  it only names a page, the API picks the sentence there that shares the most numbers and words with
  the answer, and the UI labels it "From this page:" so it is not mistaken for the model's quote. If
  nothing matches, only the page is listed.
- **When Voyage's limit is used up**, the tool returns the visitor's whole text if it is at
  most 24 chunks (about one full document), otherwise the model says to try again in a minute.
  A keyword search was not used: it misses text in another language and would make the
  model claim that something is not in the document.
- **Documents belong to one browser.** The browser keeps a random secret; the database keeps
  only its hash (`owner_hash`). Every read, search and delete filters by it.
- **Documents expire after 24 hours** (`expires_at`). Expired rows are never returned, even
  before they are deleted.
- **Only text and page numbers are stored**, not the original file.
- **Vector search uses `hnsw.iterative_scan`.** A plain HNSW scan picks the nearest chunks of
  all visitors first and filters by owner afterwards, so it can miss the visitor's own.
- **Limits:** 4 MB, 15 pages and 20,000 characters per file; 10 uploads per visitor per
  24 hours and 50 per UTC day in total. Without a card Voyage allows 3 requests and 10,000
  tokens per minute, and Vercel accepts 4.5 MB.
- **A new package, `@stackverdict/documents`,** reads files (`unpdf`, no AI involved), splits
  them into chunks and calls Voyage over HTTP. It does not import other packages; the API
  passes it the vector size and saves the result through `@stackverdict/db`.
- **Expired rows are deleted on the next upload**, so no scheduled job is needed.
- Scanned PDFs (images without text) are refused with a clear message. No OCR in v0.3.

## Consequences

- Two new accounts and secrets in the API's Vercel project: `VOYAGE_API_KEY` and
  `DATABASE_URL`.
- The Voyage limit is shared by all visitors: a second upload within the same minute may
  have to wait. Adding a card raises the limit but makes a bill possible.
- Changing the embedding model or its size means embedding every chunk again.
- Clearing the browser's storage loses access to the documents; they expire on their own.
- Uploaded text is untrusted input to the model, like web pages (ADR 0005). The tools stay
  read-only, so instructions hidden in a document cannot change anything through them.
- After the last upload, expired text stays in the database, unreadable through the API,
  until someone uploads again.
- Neon starts without the `vector` extension; it has to be enabled before the first migration.
