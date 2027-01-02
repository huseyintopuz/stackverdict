# ADR 0007 — Project memory and chat history in the browser

- Status: accepted
- Date: 2026-12-30

## Context

v0.4 is done when a second question reuses what the first conversation said about the
project: stack, team size, budget, constraints. The demo has no login, its URL is public,
and answers are paid from a one-time $5 credit.

Memory also changes the risk of prompt injection. Until now a hidden instruction in a
document or web page could affect one answer at most (ADR 0005, 0006). Something written
to memory affects every later conversation.

## Decision

- **A small request of its own looks for facts** in each message, at the same time as the answer. It
  sees only that message and the saved facts, and replies with a JSON list of quotes.
  The first version gave the answering model a tool, `remember_project`, to avoid the extra request.
  It skipped the tool too often: one plain statement was saved in 5 of 7 tries, and in the first try
  on the live site nothing was saved at all. The separate request saved the right facts in 200 of 200
  tries (10 messages, 20 times each).
- **Only the user's own words can be saved.** The request returns quotes, not summaries, and the
  API checks that each one appears, as whole words, in the user's latest message. Text from
  documents, web pages or the model itself fails that check. Older messages do not count, or a
  fact the user deleted would be saved again from the same conversation.
- **The user can add facts by hand,** for anything that is missed or was never said in a chat.
- **Facts live in the browser** (`localStorage`) and are sent with each question as `facts`.
  Without accounts a database could not bring them to another device either, and this way the
  server keeps no project data.
- **Chat history lives there too,** one entry per chat, the latest 50. A reopened chat is sent to
  the API like any other. The `conversations` and `messages` tables stay unused.
- **A new SSE event, `fact`** (id, text, replacesId), tells the browser what to store. The
  chat route adds it; the provider does not know about memory. An older web page skips it.
- **Facts are looked for only when the request has `facts`,** even an empty list. A client that
  cannot store facts causes no second request.
- **A fact can replace an outdated one.** The model refers to saved facts by their number in
  the prompt; the API translates that to the id the browser knows. A fact that is only partly
  outdated stays ("we use .NET 8 and MySQL" after a move to PostgreSQL), and the later fact wins.
- **Limits:** 20 facts of at most 200 characters. When the memory is full nothing is dropped
  silently; the user deletes facts.

## Consequences

- Every message costs a second model request, about $0.00007 on `claude-haiku-5-5`. In return the
  answer needs no memory instructions or tool, which were about 700 tokens per request.
- It runs on the same key and inside the same free answer, so the spend guard (ADR 0003) still counts
  answers. If it fails or takes longer than 15 seconds, the answer goes on without new facts.
- The user sees and can delete every fact, but cannot take them to another device, and
  clearing the browser's storage deletes them.
- Facts read like quotes ("we are two people"), not like a tidy profile.
- A quote can still be misleading if the model cuts it badly ("paid services" out of "no paid
  services"). The prompt asks for quotes that make sense on their own, and the visible list is
  the safety net.
- Text the user pastes into the chat counts as their own words.
- All tools of the answering model stay read-only.
