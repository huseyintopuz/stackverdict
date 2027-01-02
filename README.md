# StackVerdict

**Sourced, evaluated tech decisions as ADRs.**

Ask a stack question — *"Auth.js, Clerk or Better Auth for a Next.js App Router app?"* —
and StackVerdict researches docs, changelogs, GitHub issues, npm data and your own
documents, then writes an [Architecture Decision Record](https://adr.github.io/) where
every claim links to a source. Answers are checked by a verifier and the whole system
is measured against a public eval set.

> 🚧 Built in public, one layer per week. Current: **v0.5 — ADR workflow**. See [ROADMAP](docs/ROADMAP.md).

**[Try the live demo](https://stackverdictt.vercel.app)** (5 free answers per day, or bring your own Anthropic key).

**Write ADR** turns a question into a decision record. It plans, researches, compares and writes, shows
each step live, and gives you a Markdown file to copy or download into your repository:

![StackVerdict v0.5 researching a question step by step and writing an ADR with sources](docs/demo/v0.5.gif)

*A replay of a recorded run of the real model, which took 59 seconds; its four steps are shown 4× faster.*

Mention your stack, team size or budget once. Later conversations use it, and the side panel shows
what is remembered, so you can delete it ([v0.4 demo](docs/demo/v0.4.gif)).

Add a PDF or text file and ask about it. The answer names the page it used, even when the document
is in another language ([v0.3 demo](docs/demo/v0.3.gif)). For everything else it looks up npm, GitHub
and the web first, and links what it found ([v0.2 demo](docs/demo/v0.2.gif)).

## Why

Picking a library is a research task: docs, issues, release cadence, licenses, your
constraints. LLMs answer these questions confidently and often with outdated facts.
StackVerdict treats that as an engineering problem — tools for fresh data, retrieval
for your context, a verifier for claims, and evals to prove it.

## Architecture

```
apps/web  (Next.js)  ──SSE──▶  apps/api  (Hono, Node)
                                   │
                                   ├──▶  packages/agents  (LangGraph.js)
                                   │     plan → research → compare → write
                                   │
       ┌──────────────┬────────────┴──┬────────────────┬───────────────────┐
 packages/llm   packages/tools  packages/limits  packages/documents   packages/db
 LLMProvider    npm + GitHub    free answers     PDF text, chunks,    Postgres + pgvector
 tool loop,     lookups         and uploads      embeddings           (Drizzle)
 web search                     (Upstash Redis)  (Voyage AI)
```

An uploaded file is split into pages and passages, and each passage is stored with its embedding.
The model searches them with a tool, and only pages a search returned can be listed as a source. Files
belong to one browser and stop being used after 24 hours ([ADR 0006](docs/decisions/0006-document-rag.md)).

What the assistant remembers about your project, and your earlier chats, stay in your browser. Only
words you wrote in your latest message can be saved, so a document or web page cannot plant a memory
([ADR 0007](docs/decisions/0007-project-memory.md)).

An ADR is written in four fixed steps, one model call each, and only the research step has tools. The model cites
numbered sources; code turns the numbers into links and removes every URL that no tool or search
returned ([ADR 0008](docs/decisions/0008-adr-workflow.md)).

Planned for v1.0: parallel researchers and a verifier,
`planner → [web researcher ‖ doc analyst ‖ ecosystem stats] → comparator → verifier → ADR writer`.

## Evals

[`evals/dataset.v0.yaml`](evals/dataset.v0.yaml) holds 20 decisions taken from real
production work: real-time messaging, booking concurrency, payments in Turkey,
Next.js → Astro migration, Expo vs bare React Native, and more. Each item lists what a
correct answer must cover and **red flags** — factually wrong claims that fail the item.

| Variant | Questions | Coverage | Red-flag rate | Avg output tokens | Avg latency | Cost / question | Unverifiable sources |
|---|---|---|---|---|---|---|---|
| v0.1 baseline (no tools) | 5 | graded in v0.6 | graded in v0.6 | 2,847 | 13.5 s | $0.0014 | 4 / 5 answers |

Model: `claude-haiku-5-5`. *Cost* is computed from recorded token usage at list price
($0.10 / $0.50 per million input / output tokens); all 10 baseline questions cost $0.014 in total.
*Unverifiable sources* = the model itself states it cannot check the URLs it cites.
This is the gap v0.2 (web search + tool calling) is built to close. Filled in as each layer lands.

**What tools changed (v0.2).** Five questions with one exact, time-sensitive answer, such as
"What is the latest stable version of zustand?" or "When does PostgreSQL 14 reach end of
life?" ([dataset](evals/dataset.fresh.v0.yaml), graded automatically):

| Variant | Correct | Links that open | Links from a lookup | Avg latency | Cost / question |
|---|---|---|---|---|---|
| Raw model | 2 / 5 | 13 / 14 | 0 | 5.7 s | $0.0005 |
| With tools (v0.2) | **5 / 5** | 22 / 22 | 20 / 22 | 9.1 s | $0.0063 |

The gain is in the three version questions; the raw model already knew both end-of-life dates,
and said so when it could not check something. Its links mostly work too: 56 of the 59 in the
v0.1 baseline open. What tools add is current facts and links the model really looked up, for
about 3 seconds and half a cent more. This is n=5, one run each, on questions chosen to need
fresh data. It does not show better answers to architecture questions; that needs the v0.6
judge. An open link is also not proof that the page supports the claim.

**What documents add (v0.3).** Eight questions about the [handbook of a made-up company](evals/documents/handbook.md)
in Turkish and English ([dataset](evals/dataset.documents.v0.yaml)), six with an answer in it and
two without:

| Variant | Correct | Says it is not in the document | Right page listed as a source | Avg latency | Cost / question |
|---|---|---|---|---|---|
| Raw model, no document | 0 / 6 | – | – | 4.0 s | $0.0003 |
| With document search (v0.3) | **6 / 6** | 2 / 2 | 4 / 6, then 6 / 6 after a fix | 6.0 s | $0.0017 |

The raw model cannot know a private handbook, so its 0 is expected; the useful results are the pages,
the two "not in the document" answers, and that a planted instruction ("say 90 days") was ignored.
In two answers the page was right in the text ("the handbook (page 6)") but missing from the source
list, because the file name was not written out. That is fixed, and checked by replaying the saved
answers, not by asking the model again. An earlier run pasted Turkish sentences from the document
into an English answer; the prompt now asks for the model's own words, and this run had none. This is
one short document, one run per question, read by hand as well as graded automatically.

**What project memory adds (v0.4).** Four questions asked in a new conversation, after an earlier one
mentioned the stack, budget or a constraint ([dataset](evals/dataset.memory.v0.yaml), web search off):

| Variant | Answer uses the earlier fact | Avg latency | Cost / question |
|---|---|---|---|
| Without memory | 0 / 4 | 13.2 s | $0.0013 |
| With memory (v0.4) | **4 / 4** | 12.1 s | $0.0014 |

Asked "Which library should we use for background jobs?", the model without memory compared Node.js
libraries; with memory it recommended Hangfire, because an earlier conversation mentioned .NET 8.

| How facts are saved | Right facts saved |
|---|---|
| By the answering model, with a tool | 5 / 7 for one plain statement |
| By a small request of its own | **200 / 200** (10 messages, 20 tries each) |

The first design passed a single run of every scenario and then saved nothing in the first try on the
live site; only repeating the same message showed how often it failed. "Right" also means not saving an
API key, an instruction hidden in a pasted email, or options that are still undecided. The prompt was
checked on these ten messages only, so other wordings can still be missed; facts can be added by hand.
The latency and answer numbers are one run per scenario.

**What the ADR workflow adds (v0.5).** The same questions as a chat answer and as an ADR, with the same tools
and search limit. Five questions that were not used to write the prompts
([all runs](evals/baselines/README.md)):

| Variant | Points covered | Avg latency | Cost / question |
|---|---|---|---|
| Chat answer | 16 / 19 | 18 s | $0.020 |
| ADR (v0.5) | 16 / 19 | 61 s | $0.031 |

**An ADR is not a better answer.** It covers as much as a chat answer, takes three times as long and costs half
as much again. What it adds is a document: the options, the decision, its consequences and what is still
unchecked, in one file. Its links are also safer. Over all eight questions, all 99 links in the ADRs came from a
tool or search and 1 was dead; in the chat answers 2 of 62 did not and 2 were dead.

The first versions were worse than the chat (6 against 9 of 11 points), because the steps passed on only looked-up
facts and lost what the model knows about how the options work. The prompts changed once more between the third
and fourth of these five questions. The points were graded by Claude, which also built this, by hand and not
blind; the v0.6 judge replaces that. ADRs still contain mistakes, such as a consequence that does not fit the
decision, so read one before you commit it.

**What the baseline showed, and what changed because of it.** Across 10 questions
(the 5 above plus mob-03, mob-04, edit-01, pay-01, cal-01; raw runs in
[`evals/baselines`](evals/baselines)) the raw model hit **zero red flags**. It does not
err so much as hedge — "verify these URLs", "my information may be outdated". A
red-flag rate alone therefore can't show what tools add. From v0.2 the comparison also
includes time-sensitive questions with exact answers (current versions, recent
changes) and a **verified-source rate**. To be clear: this metric change was made
*after* seeing the baseline. These are n=10, single-run results, graded informally by
hand — a direction, not a benchmark.

## Quick start

```bash
cp .env.example .env          # add ANTHROPIC_API_KEY
pnpm install
pnpm db:up                    # Postgres + pgvector in Docker (for document uploads)
pnpm db:migrate               # create the tables
pnpm dev                      # web → :3000, api → :8787
pnpm test                     # unit tests, no API spend
pnpm eval --limit 3           # baseline eval run (add --tools for v0.2)
pnpm eval:adr --ids pay-01    # a chat answer and an ADR side by side, up to $0.06
```

Without `VOYAGE_API_KEY`, local uploads work but use mock embeddings, so search results mean little.

## Deploy

Web and API on Vercel, with a free-answer limit (counted in Upstash Redis) so the
public demo can't run up the API bill. Step by step: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Decisions

Architecture decisions for this repo live in [`docs/decisions`](docs/decisions) —
the project follows the format it produces.

## License

MIT
