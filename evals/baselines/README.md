# Baselines

Tracked copies of eval runs that later layers are compared against
(`evals/results/` is git-ignored).

## v0.1 — raw model, no tools (2026-12-14)

| File | Questions |
|---|---|
| `2026-12-14T18-04-47-380Z_baseline.json` | rt-01, rt-02, fw-01, fw-02, df-01 |
| `2026-12-14T18-13-43-980Z_baseline.json` | mob-03, mob-04, edit-01, pay-01, cal-01 |

All 10 answers finished with `stopReason: "end_turn"` (none truncated).

Excluded runs:

- `2026-12-14T17-37-51-775Z` — invalid: `max_tokens` was 2048 and 4 of 5 answers were
  cut off. This run led to stop-reason tracking and the higher token limit in `run.ts`.
- `2026-12-14T18-08-14-880Z` — valid, but the same five questions as `18-13-43`;
  kept out so each question appears once. A repeat run, not a second sample set.

## v0.2 — fresh facts, raw model vs tools (2026-12-29)

Model `claude-haiku-5-5`, `dataset.fresh.v0.yaml`, one run per question.

| File | Variant | Questions |
|---|---|---|
| `2026-12-29T20-39-07-681Z_fresh-baseline.json` | raw model | fresh-01 to fresh-05 |
| `2026-12-29T20-47-41-232Z_fresh-tools.json` | `--tools` | fresh-01 to fresh-03 |
| `2026-12-29T20-48-23-015Z_fresh-tools.json` | `--tools` | fresh-04, fresh-05 |

An earlier `--tools` run stopped on a GitHub rate limit in the grader and saved no results. The
runner now reads expected values before the first model call.

## v0.3 — document questions, raw model vs document search (2026-12-30)

Model `claude-haiku-5-5`, `dataset.documents.v0.yaml`, one run per question.

| File | Variant | Questions |
|---|---|---|
| `2026-12-30T13-29-33-850Z_documents-baseline.json` | raw model | doc-01 to doc-08 |
| `2026-12-30T13-30-17-817Z_documents.json` | `--documents` | doc-01 to doc-08 |
| `2026-12-30T13-35-48-571Z_documents-named-pages.json` | `--documents`, after pages named in the text became sources | doc-01, doc-05, doc-06 |
| `2026-12-30T18-20-09-942Z_documents-own-words.json` | `--documents`, after the prompt asked for the model's own words in the language of the question | doc-01 to doc-08 |

The last run is the one in the README. Its file says 4 / 6 right pages, as measured. doc-01 and doc-06
wrote "the handbook (page 6)" without the file name, which was not matched then. Replaying the saved
answers through the fixed matching gives 6 / 6; the model was not asked again.

An earlier raw-model run is left out: three of its questions could be hit by listing common practice
("often 50%"), so they were replaced with questions that have unusual values. The raw model's
answers to doc-07 and doc-08 are not counted in the README, because it had no document to check.

## v0.4 — project memory (2027-01-02)

Model `claude-haiku-5-5`, `dataset.memory.v0.yaml`, one run per scenario, web search off.

| File | Variant | Scenarios |
|---|---|---|
| `2027-01-02T09-19-56-264Z_no-memory.json` | `--no-memory`: only the final questions | mem-01 to mem-04 |
| `2027-01-02T09-20-18-280Z_memory-first-prompt.json` | memory, first wording of prompt and tool | mem-01 to mem-06 |
| `2027-01-02T09-23-15-399Z_memory.json` | memory, final wording | mem-01 to mem-06 |
| `2027-01-02T10-54-42-423Z_memory-own-request.json` | memory, facts found by a request of their own | mem-01 to mem-09 |
| `2027-01-02T10-54-39-705Z_saving.json` | `eval:saving 20`: only the saving, 20 tries per message | mem-01 to mem-09 |

The README uses the last two and the run without memory. mem-07 to mem-09 were added after mem-07's
sentence was not saved on the live site. Two checks were changed after reading the first answers:

- mem-04 passed although "We use MySQL 8" was never saved, so replacing it was not tested. `saved` now
  looks at every conversation, not only the last.
- mem-03 passed without memory because of a general remark on sending data abroad. It now looks for
  "Laravel". The saved no-memory file still says `usedFact: true` there; by the new check it is false.

The answering model did not save every fact. Repeating the first message of mem-04, it saved the fact in 4 of 7
tries with the first wording and in 5 of 7 with the final one. That is too few to call it better.
These repeats stopped after the save or at 700 tokens and were not kept as files.

## v0.5 — chat answer vs ADR (2027-01-02)

Model `claude-haiku-5-5`, `dataset.v0.yaml`, `pnpm eval:adr`: same prompt, tools and search limit for both.
Graded by Claude while building v0.5, by hand and not blind: how many `must_cover` points each answer makes.
No answer asserted a red flag.

| File | Question | Chat | ADR |
|---|---|---|---|
| `2027-01-02T16-12-13-710Z_adr-first-prompts.json` | cal-01 | 2 / 3 · 17 s · $0.013 | 3 / 3 · 64 s · $0.033 |
| `2027-01-02T16-14-25-541Z_adr-second-prompts.json` | form-01 | 4 / 4 · 15 s · $0.013 | 1 / 4 · 51 s · $0.030 |
| `2027-01-02T16-14-25-541Z_adr-second-prompts.json` | book-02 | 3 / 4 · 9 s · $0.001 | 2 / 4 · 48 s · $0.029 |

The first ADRs were worse than the chat on two of three questions. The steps passed on only facts that had been looked up,
so what the model knows about how the options work was lost: the ADR on forms did not mention how Formik and
React Hook Form re-render. Since then the plan names the criteria that decide, and the comparison may explain
mechanisms from the model's own knowledge. Writing both ADRs again from the saved research then made 3 / 4
points each. That is not proof: the prompts were changed after reading these very answers.

Three questions that were not used for the prompts, chosen before the run:

| File | Question | Chat | ADR |
|---|---|---|---|
| `2027-01-02T16-19-06-810Z_adr-criteria.json` | edit-01 | 3 / 4 · 18 s · $0.025 | 3 / 4 · 65 s · $0.033 |
| `2027-01-02T16-19-03-365Z_adr-criteria.json` | pay-01 | 4 / 4 · 21 s · $0.025 | 4 / 4 · 62 s · $0.030 |
| `2027-01-02T16-18-59-467Z_adr-criteria.json` | mob-01 | 3 / 4 · 25 s · $0.026 | 2 / 4 · 58 s · $0.030 |

A point that an answer raises but could not check counts as made. 10 / 12 against 9 / 12 is no real difference
with three questions and one grader: **the ADR is not shown to be better than a chat answer.** Mistakes found
while reading the ADRs:

- edit-01 does not say that react-quill breaks on React 19, which the chat answer found, and tells a reader
  of the MIT-licensed core to budget for a paid plan.
- mob-01 chooses to keep the native folders, then lists consequences of regenerating them.
- pay-01 calls deposit holds unconfirmed; the chat answer found iyzico's documentation of them.

Links, over all six questions: 76 in the ADRs, all returned by a tool or search, none dead; 49 in the chat
answers, one not returned, two dead.

After reading those mistakes, the research looks first for what could rule an option out, and the writer checks
that the consequences follow from the decision. Two more questions, chosen by their text before the run:

| File | Question | Chat | ADR |
|---|---|---|---|
| `2027-01-02T17-54-50-315Z_adr-rule-out-first.json` | mob-04 | 2 / 3 · 15 s · $0.013 | 3 / 3 · 62 s · $0.031 |
| `2027-01-02T17-54-50-315Z_adr-rule-out-first.json` | fw-02 | 4 / 4 · 14 s · $0.013 | 4 / 4 · 59 s · $0.030 |

The ADR on mob-04 lists what breaks between NativeWind v2 and v4; the chat answer says it did not check. Two
questions do not show that ADRs are better in general, only that they are no longer behind here. Still wrong:

- mob-04 says tokens cannot be shared while staying on v2, although the neutral token file it recommends would do that.
- fw-02 mentions "our lookups" and a claim it does not make, both internal notes. One of its 11 links is dead.

The chat answer on fw-02 wrote its links as HTML, despite the rule in the prompt, and one link was not returned by a
tool or search. The web app now turns such links into Markdown.

## v0.6 — the judge, tried on saved answers (2027-01-02)

Judge `claude-haiku-5-5`, `dataset.v1.yaml`: the 10 answers of v0.1 and the 16 of v0.5, graded twice.

| File | Points found | Cost |
|---|---|---|
| `2027-01-02T18-27-47-938Z_judge.json` | 80 / 99 | $0.014 |
| `2027-01-02T18-28-13-562Z_judge.json` | 80 / 99 | $0.014 |

- **Repeatable:** 97 of 99 decisions were the same in both runs. The other two are both about what breaks between
  NativeWind v2 and v4.
- **Red flags:** none of the 26 answers asserts one, so 12 short made-up answers were graded too, once each. The judge
  caught all 6 that assert a red flag and cleared all 6 that call it wrong. Real answers are longer and less clear.
- An earlier run read "lower-cost path" as money, could not read one answer with HTML links and missed a quote from a
  table. The point was reworded and the code fixed after that, so these runs are not unseen data.
- **Agreement with a human:** the project owner graded 10 of these answers (5 questions, chosen at random, chat and ADR
  each, not labelled) in `2027-01-02_human-grades.json`. The judge agreed on 37 of 38 points in both runs
  (Cohen's kappa 0.93): 28 both yes, 9 both no.
- The one difference: the `book-02` chat answer says its check is safe "under concurrency" but not that
  check-then-insert is unsafe. The human counted that as covered, the judge did not. The prompt was left as it is.
- This is one grader, 10 answers and only 9 points that both call missing. It covers points, not red flags, and says
  whether a point is there, not whether the answer is good.

## v0.6 — do the linked pages back the claims? (2027-01-02)

`pnpm eval:sources` with `claude-haiku-5-5` on the v0.5 answers. A claim is a sentence and one page it links to.

| File | Answers | Claims | supports | partly | contradicts | silent | unreadable | Cost |
|---|---|---|---|---|---|---|---|---|
| `2027-01-02T18-53-23-304Z_sources.json` | 12 with links, the last one in part | 181 | 145 | 14 | 3 | 15 | 4 | $0.057 |
| `2027-01-02T18-54-39-588Z_sources.json` | `mob-04` and `fw-02`, the last one in part | 45 | 40 | 2 | 1 | 0 | 2 | $0.014 |

Claude read the 32 warnings of the first run against the full pages (not blind, and not a human):

| Warning | Real problem | False alarm | Fault of the tool, fixed afterwards |
|---|---|---|---|
| `contradicts` or `silent` (18) | 6 | 5 | 7 |
| `partly` (14) | 2 | 12 | 0 |

- **Found:** for example, the `pay-01` ADR gives PayTR's rate as 2.49% + 0.25 TRY, but its page says "from 2.19%", names no
  PayTR fee and calls 2.49% unconfirmed; the `book-02` ADR cites a blog post for a partial `WHERE` constraint that the
  post never mentions.
- **Fixed:** a login wall counted as a page (4), npm READMEs were not read (1), and the excerpt of a long page left out the
  sentence that answers the claim (2). The second run has the first two fixes. The excerpt fix was only tested without
  the model: it keeps 66 of the 69 quotes found on long pages, and the sentence that was missing.
- **Made-up claims:** 12 of 12 right (9 false or not on the page, 3 true), with an earlier wording of the prompt.
- Of the claims marked `supports`, 30 chosen at random were read with their quotes; none was wrong. That does not show
  how many problems the check misses.
- `supports` means the page says it, not that it is true or that the page is a good source.

## v0.6 — the score that CI checks (2027-01-02)

`pnpm eval:score` with `claude-haiku-5-5`: all 20 questions of `dataset.v1.yaml`, 77 points, lookups but no web search.

| Run | Points covered | Red flags | Cost |
|---|---|---|---|
| First try, 29 failed lookups, GitHub's hourly limit used up (not kept) | 61 (79.2%) | 0 | $0.046 |
| `2027-01-02T19-53-23-059Z_score.json`, the one in `scores.json` | 64 (83.1%) | 0 | $0.047 |
| `2027-01-02T19-54-51-629Z_score.json`, 12 lookups refused by the limit | 62 (80.5%) | 0 | $0.048 |
| Prompt made worse on purpose: "at most three sentences" (not kept) | 34 (44.2%) | 0 | $0.027 |

- **Limit, 74%:** the three normal runs average 80.9%. Between the last two, 12 of 77 points changed, which means a
  standard deviation of about 3 points for one run. The limit is two of those below the average. Only one of the three
  runs is clean, so set it again once there are more runs with a `GITHUB_TOKEN`.
- In the worse-prompt run one answer got no usable grade and counts as 0 of 4; without it the run covers 34 of 73 (46.6%).
- The gate was tried on a copy of the repo: it passes unchanged, and fails for a changed prompt, a changed question and
  the grades of the worse prompt.
