---
type: spec
status: built
date: 2026-12-26
issue: "https://github.com/rehbeinjarrod/scorpion/issues/688"
requirements:
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0022-costly-or-destructive-operations-are-safe-by-default.md
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
  - ../requirements/0031-commands-are-machine-readable.md
tags: [spec, ledgers, skills]
---

# Touched rows: review and prove only what a diff moves

It slices these requirements:

- [REQ-0011: Every story's pinning is recorded and proven mechanically](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md), its criterion that a touched story's pinning is proven again, and judged again where the proof can't settle it.
- [REQ-0022: Costly or destructive operations are safe by default](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0022-costly-or-destructive-operations-are-safe-by-default.md), for how `specs pinned` takes its scope.
- [REQ-0023: Agent judgement is evaluated, and a case reruns only when its inputs change](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md), for the cases of the skills this changes.
- [REQ-0031: Commands are machine-readable](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0031-commands-are-machine-readable.md), for what `specs pinned --base` prints and how it exits.

## Problem Statement

After every ticket, an agent runs `npm run specs -- touched` and spawns a fresh `review-ledger` agent for each ledger it lists. That cost grows with every spec that lands, and almost never finds anything:

- **The listing is by file.** A ledger is listed when any file any of its rows names has changed, though a row names an exact test and exact text. Replaying the 54 PRs since 16 December 2026 that changed code, tests or skills, it listed 505 of a possible 793 ledgers (64%), and 28 of those PRs listed at least 80%.
- **One shared file causes most of it.** `tests/committed-docs.test.ts` is named by 15 of 16 ledgers, and was the only reason for 181 listings, counted over all 96 PRs in that time.
- **The review is by ledger.** One touched row has an agent judge every row of its ledger that isn't superseded, class every story of its spec again, and prove every mutation the ledger holds.
- **The proof comes last.** `specs pinned` could settle many rows with no agent, but runs only once an agent has started.
- **Uncommitted work is missed.** `specs touched` compares the merge base with `HEAD`, so it silently lists nothing for work not yet committed.

## Solution

1. **`specs pinned --base <ref>`.** It finds the touched rows, proves them, and lists the rows left to judge, each with its causes. `specs touched` is retired.
2. **A passing proof settles what it can.** A row touched only through code its test shares with others is settled when its proof passes. No agent sees it.
3. **One fresh agent per ticket, or none.** It judges only the rows handed to it, across ledgers, and classes only their stories.
4. **A whole-ledger review stays.** `/spec-review` on a closed spec still judges every row.

In the same replay, this lists 224 ledgers instead of 505, and cuts the mutations to prove from 62,938 to 3,225. Of 1,186 touched rows, 513 were touched only through shared test code.

| Part | In `check`? | Where it runs |
|---|---|---|
| `specs pinned --base` | No | After a ticket's code review, by an `AGENTS.md` rule |
| `review-ledger` on listed rows | No | In one fresh agent, when any row is left to judge |
| `review-ledger` on a whole ledger | No | From `/spec-review` on a closed spec |

## User Stories

### Finding the touched rows

1. As an agent, I want `npm run specs -- pinned --base <ref>` to find each touched row of the landed ledgers, prove those that name tests, and list the rows left to judge, so that I prove and review only what my change could have moved.
2. As an agent, I want a row to be touched when the diff adds or edits it, so that a row changed by hand is always proven.
3. As an agent, I want a row to be touched when a test it names changed, was renamed or is gone, so that a weakened test is noticed.
4. As an agent, I want a row to be touched when code in its test's own file that the test uses changed, such as a helper, a constant or a hook, so that a test weakened from outside its body is noticed.
5. As an agent, I want a row to be touched when a mutation's text no longer appears exactly once in its file, so that a mutation the change broke is rewritten.
6. As an agent, I want a row to be touched when what surrounds a mutation's text changed, so that a mutation that has come to remove more or less than its story is judged again.
7. As an agent, I want a change elsewhere in a file a row names to leave the row untouched, so that adding a test to a shared file lists no ledger.
8. As an agent, I want a row that names no tests to be touched only when the diff adds or edits it, so that `eval-only`, `done` and unpinned rows aren't judged because of a neighbour.
9. As an agent, I want a superseded row never to be touched, so that a story a later spec owns isn't judged again.
10. As an agent, I want a ledger with no landed spec left out, so that spec review alone owns it until closure.
11. As an agent, I want the comparison to be from the merge base with `<ref>` to the working tree, uncommitted and untracked files included, so that the answer is right before a commit as well as after.
12. As an agent, I want a row whose files can't be parsed to be touched and left to judge, so that a doubt is never read as untouched.

### Proving and listing

13. As an agent, I want a row touched only through its test file's shared code to be settled when its proof passes, so that no agent starts for a question the proof answers.
14. As an agent, I want every other touched row, and each row whose proof has a finding, listed as left to judge, with its ledger, story, part and causes, so that the reviewer has one complete worklist.
15. As an agent, I want the JSON to hold the findings, the rows settled and the rows to judge, so that the next step and the PR can be written from it.
16. As an agent, I want exit 1 only when there are findings, 0 otherwise and 2 when the command can't run, so that rows left to judge don't read as a failure.
17. As an agent, I want no throwaway clone made when no touched row names tests, so that a change that moves nothing costs almost nothing.
18. As an agent, I want `specs pinned` with none of a ledger, `--all` and `--base` to print its usage and exit 2, and `--all` to cover every ledger, so that a costly run is never started by accident.
19. As an agent, I want `specs pinned` given more than one of a ledger, `--all` and `--base` to be a usage error, so that it never picks one for me.
20. As an agent, I want `specs pinned --base` to be deterministic, have `--help`, and not run in `check`, so that it is predictable and `check` stays fast.
21. As a maintainer, I want `specs touched` removed, with its usage, so that one command answers which rows a change touches.

### Reviewing the rows left to judge

22. As the operator, I want an `AGENTS.md` rule saying that, after acting on the code review, an agent commits its work, runs `specs pinned --base origin/main`, and, when any row is left to judge, spawns one fresh agent, not a fork, that calls `review-ledger` with those rows, its result committed, so that the implement's context doesn't shape the judgement.
23. As the operator, I want that rule to say the implementing session never repairs a finding itself, so that nobody re-pins their own work.
24. As the operator, I want that rule to start no agent when no row is left to judge, so that a clean change costs no review.
25. As an agent, I want `review-ledger` to take either a landed spec and a base ref, or a list of rows to judge and a base ref, to read what it needs of the specs, ledgers and diff, and to return row changes, each with its reason and any class change, so that a ledger is reviewed by one rule at either scope.
26. As the operator, I want `review-ledger`, given rows, to judge and change only those rows, so that its cost follows the change and not the ledger.
27. As an agent, I want `review-ledger` to run `specs check`, then `specs pinned --base` when given rows or `specs pinned` on the ledger when given a landed spec, so that it hands back ledgers that hold.
28. As the operator, I want a landed ledger's rows rewritten, class changes included, wherever a review judges them and the build lets a lower layer of the pyramid hold their story, each change explained, so that a ticket's review moves the rows it was handed and a closed spec's review moves any row.
29. As an agent, I want `classify-stories` to take, optionally, the stories to class, and to return entries for those alone, so that judging one row doesn't class a whole spec.
30. As an agent, I want `classify-stories` without that list to class every story as now, so that spec review and the `pass-k` cases are unchanged.
31. As the operator, I want `spec-review` on a closed spec to keep handing `review-ledger` the landed spec, so that I can have every row judged when I choose.

### Reporting

32. As the operator, I want the PR's `## Ledgers` section to say how many touched rows the proof settled, how many were judged, and each row change with its reason, and to name no ledger where nothing changed, so that I read only what moved.
33. As the operator, I want the `pr` skill to include that section only when a row was touched, so that other PRs stay short.

### Evals, docs and acceptance

34. As the operator, I want a `review-ledger` case that hands it rows from two ledgers, so that judging a worklist, and leaving every other row alone, is graded.
35. As the operator, I want the `review-ledger` case where nothing changes to hand it a touched row that needs no change, so that restraint is graded on the new path.
36. As the operator, I want a `classify-stories` case that names the stories to class, so that returning only those is graded.
37. As a reader, I want the feature map to carry `evals rehash`, `evals run --runs` and `specs pinned --base`, and the core skills, so that it says how to use them.
38. As a reader, I want the glossary to define **Pin** and **Touched row**, so that the terms mean one thing.
39. As a maintainer, I want one parser to find both a test's title and its extent, so that `specs check` and `specs pinned` agree on what a test is.
40. As the operator, I want the finished command replayed over the 54 PRs behind this spec, and its counts set beside the simulation's on the PR, so that the saving is measured and not assumed.

## Supersedes

- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 41, part a: by story 28, part a
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 41, part b: by story 28, part b
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 42: by story 1
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 43, part a: by story 20, part a
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 43, part b: by story 20, part b
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 44, part a: by story 25, part a
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 44, part b: by story 25, part b
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 45, part a: by story 27, part a
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 45, part b: by story 27, part b
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 49: by story 22
- [Composable skills](https://github.com/rehbeinjarrod/scorpion/issues/480) story 56: by story 37
- [Shrink prose](https://github.com/rehbeinjarrod/scorpion/issues/267) story 20: by story 18

## Implementation Decisions

### Touched rows

- One module in the specs code owns what a row's pin is, and whether it differs between two versions of the repo. `specs pinned --base` asks it which rows are touched and why. Its callers never compare files themselves.
- The base side is read at the merge base, the other side from the working tree, as `mutate --base` does.
- A named test's own text is its whole `test(` or `it(` call. The code it uses is every top-level declaration in its file that it reaches by name, directly or through another, and the hooks and declarations of the `describe` blocks around it. An import counts only as its own line: changes inside an imported file don't touch a row.
- What surrounds a mutation's text depends on its file:
  - **TypeScript**: the top-level declarations the text overlaps.
  - **Markdown**: the section under the nearest heading.
  - **Anything else**: the text alone, so only its going missing or becoming repeated touches the row.
- Causes are a fixed set: the row was edited, a named test changed, code the test uses changed, a mutation's text is missing or repeated, a mutation's surroundings changed, a file couldn't be parsed, and the proof has a finding. A row lists every cause that applies.
- Only the cause "code the test uses changed", on its own, can be settled by a passing proof.
- A comparison is of text as written. A formatting change may touch a row that didn't need it, which is the safe way to be wrong.
- `@babel/parser`, already a dev dependency, replaces the hand-written tokenizer behind `specs check`'s test titles. The specs commands are repo tooling and never ship in the plugin.

### The command

- `--base` is a third scope of `specs pinned`, beside a ledger and `--all`. The proof itself is unchanged: the same row proof, in the same throwaway clone, run on the touched rows alone.
- Its JSON holds `findings`, in today's shape, `settled` and `judge`. Each `judge` entry has the ledger, story, part and causes.
- `specs touched` goes from the code, the usage, `AGENTS.md`, the feature map and the skills. Nothing keeps it as an alias.
- No CI job runs `--base`. The weekly `specs pinned --all` stays as the backstop.

### The skills and rules files

- `AGENTS.md` states when to commit, run the command and spawn the agent, and that the implementing session doesn't repair a finding. `review-ledger` states how rows are judged.
- The commit comes first so that the agent's ledger edits are the only uncommitted change, easy to read, undo and commit alone. The command doesn't depend on it.
- `review-ledger` states that a judged row changes class when a lower layer can now hold its story, what it takes, and which commands it runs at each scope. Those statements hold part a of stories 25, 27 and 28; what an agent does with them is part b.
- Given rows, `review-ledger` opens unpinned rows as issues only among those rows. Its other steps are as now at both scopes.
- `classify-stories` gains one optional input, the stories to class. Its clauses don't change.
- The `pr` skill fills `## Ledgers` from the command's JSON and the reviewer's report.

### Requirements, glossary and ADRs

- REQ-0011's last criterion is reworded to match, and the glossary gains **Pin** and **Touched row**, before the first ticket.
- No ADR: each decision here can be reversed at little cost.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files. They never call the touched-row module or the parser directly.
- Seams, agreed with the operator, each one that exists already:
  - **`runSpecs`**, the specs command's entry function, against a temporary git repo. Prior art: `tests/specs-touched.test.ts`, whose cases for the merge base, bad usage and a missing base move over, `tests/specs-pinned.test.ts` and `tests/specs-check.test.ts`.
    - Each cause, on its own and with others; each change that must not touch a row, such as a new test in a shared file; a superseded row, a row naming no tests and a ledger with no landed spec.
    - A row settled by its proof, one left to judge although its proof passes, and one whose proof fails.
    - Uncommitted and untracked work, and work `main` made since the merge base.
    - The JSON, the three exit codes, each bad combination of scopes, and no clone made when nothing needs proving.
    - `specs check`'s existing title tests, unchanged, as proof that the parser replaced the tokenizer safely.
  - **The text of skills and rules files**, for the rules a ledger row needs held. Prior art: `tests/review-ledger-skill.test.ts`, `tests/pr-skill.test.ts`, `tests/feature-map.test.ts` and `tests/committed-docs.test.ts`.
  - **Eval cases**, for judgement, with their graders and scaffolds. Prior art: `evals/cases/review-ledger/`, `evals/cases/classify-stories/`, `tests/eval-graders.test.ts` and `tests/eval-case-scaffolds.test.ts`.
- The replay is a one-off event, a `done` row with its PR as evidence.

## Out of Scope

- Following imports, such as `tests/helpers`, or noticing changes in source files no row names. Today's rule misses both too. The weekly run catches a pin they break, but not a mutation they make unfair.
- Telling, per ticket, that a new test or check could now pin an older story better. In the replayed PRs, reviews made nine such changes. A closed spec's review looks for them.
- Judging whether a mutation in a file other than TypeScript or Markdown is still fair after its surroundings change.
- Splitting `tests/committed-docs.test.ts` by document. It would help locality, and adds little here once rows are matched.
- Recording what a review last judged, so that a skipped review could be detected.
- Making `specs pinned` prove rows in parallel.

## Further Notes

- Build order:
  1. The parser, with `specs check` moved onto it.
  2. `specs pinned --base`, beside `specs touched`.
  3. `classify-stories`' story list, then `review-ledger`'s two scopes, with their cases.
  4. The `AGENTS.md` rule and the `pr` skill, then removing `specs touched`.
  5. The replay, recorded on its PR.
- The replay figures come from a throwaway script that applied these rules to past PRs, leaving out the eval-ledger and closure PRs. It didn't measure agent time or tokens.
- The cases that cover Composable skills stories 41b, 44b and 45b are retagged to this spec's stories.
- Until step 4 lands, this spec's own tickets follow today's rule.

