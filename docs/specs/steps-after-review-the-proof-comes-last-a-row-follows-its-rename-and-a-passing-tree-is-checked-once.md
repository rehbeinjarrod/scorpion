---
type: spec
status: built
date: 2026-12-29
issue: "https://github.com/rehbeinjarrod/scorpion/issues/779"
requirements:
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0014-red-work-cannot-move-on.md
  - ../requirements/0020-checks-are-fast-enough-for-where-they-bind.md
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
tags: [spec, checks, ledgers, skills]
---

# Steps after review: the proof comes last, a row follows its rename, and a passing tree is checked once

It slices these requirements:

- [REQ-0011: Every story's pinning is recorded and proven mechanically](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md), its criterion that a touched story's pinning is proven again, and judged again where the proof can't settle it.
- [REQ-0014: Red work cannot move on](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0014-red-work-cannot-move-on.md), its criterion that an agent's turn ending with the checks red is blocked.
- [REQ-0020: Checks are fast enough for where they bind](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0020-checks-are-fast-enough-for-where-they-bind.md), its criterion that the checks run at every turn finish within the time their hook allows.
- [REQ-0023: Agent judgement is evaluated, and a case reruns only when its inputs change](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md), for the case of the skill this changes.

It settles [Decide how the steps after code review are sequenced](https://github.com/rehbeinjarrod/scorpion/issues/742), which collected evidence from five builds: #734, #735, #754, #764 and #766. It changes behaviour that [Touched rows](https://github.com/rehbeinjarrod/scorpion/issues/688) and [Bind](https://github.com/rehbeinjarrod/scorpion/issues/137) decided.

## Problem Statement

After its code review, a build spends most of its time waiting, and its checks can't be trusted while it does. In the five builds, the implement took 2 to 7 minutes and everything after it 25 to 40.

- **`check` is red by design.** Renaming a test or rewording text a mutation names turns `specs check` and `test` red at the first commit. Only the `review-ledger` agent may repair a row, and it runs late, so `check` stayed red for up to 29 minutes. That blocked six turns in three builds, and hid a real failure for 6 minutes in #735 and 20 in #754.
- **Agents dodge the hook.** In the same three builds the agent waited in a shell loop instead of ending its turn. A faulty loop cost 9 and a half minutes in #754.
- **The proof goes out of date.** `mutate`'s answers changed `src/` or tests after `specs pinned --base` in #734 and #735, and a late fix did in #754. No rule asked for another proof. In #754 a voluntary one found 2 more rows to judge.
- **The `Stop` hook repeats itself.** It runs the full check, 90 to 120 seconds, at every turn that ends while the branch is ahead: 3 to 7 times a build, often beside the proof, the ledger agent or the evals. In #764 one unchanged commit was checked six times.
- **The hook times out silently.** Its limit is 120 seconds. In four of the five builds a run was cancelled at the limit, and the turn ended with nothing said. Twice `check` was red at the time.
- **The ledger agent judges rows nothing moved.** In #754, #764 and #766, 116 of the 118 rows left to judge were listed only because text somewhere in their mutation's Markdown section changed. None of them changed. Those ledger passes took 14 to 16 minutes each.
- **The proof runs twice on one commit.** In #764 the ledger agent changed no row, then ran the proof again for 6 minutes. In #766 the implement ran it twice, only to save its output for the agent.

## Solution

The steps after the code review run in an order where nothing changes code after the proof: `comment-sicko`, then `mutate` and its answers, then the commit, the proof and the ledger agent, then any evals. When a commit does follow the proof, the proof runs again.

The implementing agent keeps a ledger row pointing at what its own diff renamed, moved or reworded, so `check` is green from the first commit and any red is real. Every row it edits still goes to the ledger agent, which alone judges whether the row is still pinned.

A full check that passes on a clean tree is recorded, and the `Stop` hook stays silent when a turn ends on that tree again. The hook has 300 seconds, and says so when it runs out of time.

A mutation's surroundings in Markdown shrink from its section to its own block, so an edit elsewhere in a section lists no row. The ledger agent runs no second proof when it changed nothing.

## User Stories

### The order of the steps

1. As the operator, I want the `finish-build` skill to put the steps after the code review in this order: `comment-sicko`, then `mutate` and its answers, then the commit, `specs pinned --base origin/main` and the `review-ledger` agent, then the ticket's eval cases, so that the proof runs on code no later step changes.
2. As the operator, I want a rule that any commit made after the proof runs `specs pinned --base origin/main` again, except the ledger agent's own commit and one that only records eval results, so that the proof covers the code that merges.
3. As the operator, I want the rows that a later proof newly lists under `judge` handed to the same ledger agent, resumed, so that a late fix costs seconds and not a second full review.
4. As the operator, I want no agent started or resumed when a later proof lists no new row under `judge`, so that a late change that moves nothing costs only the proof.
5. As a reader of `finish-build`, I want that rule to replace the one for a fix that follows a failing eval case, so that when to prove again is stated once.
6. As the operator, I want the eval step to stay last, with its fix path unchanged apart from that rule, so that a fresh result isn't made stale by a later step.

### A row follows what the diff renamed

7. As an agent building a ticket, I want to change a ledger row's test name or test file when my diff renamed or moved that test, so that `specs check` is green from my first commit.
8. As an agent, I want to change a mutation's file when my diff moved its text word for word, so that a moved sentence doesn't break the row.
9. As an agent, I want to change a mutation's text to the new words when my diff reworded it, and its replacement where that repeats the old words, so that a doc edit doesn't leave `check` red.
10. As the operator, I want every row the implementing session edits listed under `judge` and judged by the ledger agent, so that nobody settles their own pin.
11. As the operator, I want the rule to say that the implementing session changes nothing else in a row, and never repairs a finding of the proof, so that whether a row is still pinned stays the ledger agent's judgement.
12. As the operator, I want the implementing session to leave a row alone when its diff deleted a test the row names, or the text a mutation names, with nothing taking its place, so that a lost pin is judged and not patched.
13. As the operator, I want the commit that leaves such a row red to say in its message that `check` is red and which rows cause it, so that an expected red is declared and every other failure is read as real.

### A passing tree is checked once

14. As an agent, I want a full `check` that passes on a clean tree to record that tree, so that the same tree isn't checked again when my turn ends.
15. As an agent, I want the `Stop` hook's own run to record a clean tree it found green, so that the next turn ending on it is silent.
16. As an agent, I want the hook to print nothing and run no step when my turn ends on a clean tree at the recorded commit, so that waiting for a background agent costs nothing.
17. As the operator, I want the hook to run `check` when the branch is ahead of its upstream, or, with no upstream, ahead of `origin/main`, unless the tree is clean and at the recorded commit, so that unpushed commits are still checked once.
18. As the operator, I want a red result never recorded, so that a failure is tried again and a flaky one can't stick.
19. As the operator, I want a tree with uncommitted or untracked changes always checked and never recorded, so that only a commit can be trusted as passing.
20. As the operator, I want a new commit to make the record stale, so that every commit is checked at least once.
21. As the operator, I want the record kept in the checkout's own git folder, so that it is never committed and no clone or worktree shares it.
22. As the operator, I want `pre-push` and CI to run the full check whatever the record says, so that the record can only save a turn's check, never a push's or a merge's.
23. As the operator, I want no flag or variable that writes the record without a passing run, so that an agent can't skip the hook by asking.

### A hook that says when it ran out of time

24. As the operator, I want the `Stop` hook's limit in the repo's settings raised to 300 seconds, so that a check of about 2 minutes has room when it runs beside other work.
25. As an agent, I want the hook to stop its own run before that limit and block, saying that the check timed out and which steps hadn't finished, so that a timeout is never read as a pass.
26. As the operator, I want a run that timed out never recorded as passing, so that the next turn checks again.
27. As the operator, I want the hook to end the steps it started when it stops itself, so that no test run carries on beside the next one.

### Narrower surroundings in Markdown

28. As an agent, I want a mutation's surroundings in a Markdown file to be the block that holds its text: its paragraph, its table row, its fenced block, or its list item with the items nested under it, so that only a change beside the mutation touches the row.
29. As an agent, I want a change elsewhere in the same section to leave the row untouched, so that one edit to a long section doesn't list every row that mutates it.
30. As an agent, I want a mutation whose text spans several blocks to have all of them as its surroundings, so that no part of it is left unwatched.
31. As an agent, I want a mutation whose text is in a heading to have that heading as its surroundings, so that every mutation has some.
32. As the operator, I want a row listed only for its surroundings still left to judge, not settled by its proof, so that a mutation that came to remove more or less than its story is judged.
33. As an agent, I want surroundings in TypeScript and in every other kind of file unchanged, so that this changes only what the evidence showed was too wide.
34. As a reader, I want `specs pinned --help` and the **Touched row** glossary entry to agree with the narrower surroundings, so that the terms mean one thing.
35. As the operator, I want the finished command replayed over PRs #755, #769 and #771, with the rows it lists set beside the 118 judged then, so that the saving is measured and the two rows that changed are shown still listed.

### The ledger agent's proof

36. As the operator, I want the implementing session to hand the JSON of its own `specs pinned --base` run to the ledger agent in its prompt, so that the proof isn't run a second time just to pass its result on.
37. As the operator, I want `review-ledger`, given rows and that result, to run `specs check` and no proof when it changed no row, so that a review that changes nothing doesn't prove the same commit twice.
38. As the operator, I want `review-ledger` to run the check and the proof, as now, when it changed a row, so that it still hands back ledgers that hold.
39. As an agent, I want `review-ledger` given rows without a proof result to run the proof as now, so that it never judges without one.
40. As the operator, I want `review-ledger` given a landed spec unchanged, so that spec review still proves the whole ledger.
41. As the operator, I want a `review-ledger` eval case that hands it rows, a proof result and a diff that moves none of them, graded on running no proof, so that the restraint is scored.

### Docs

42. As a reader, I want the conventions table to carry the hook's record and its time limit with the tests that prove them, so that the enforced rules stay listed in one place.
43. As a reader, I want the feature map and the `check --help` text to say when the hook is silent, what it records and what it does at its limit, so that the behaviour can be looked up.

## Supersedes

- [Touched rows](https://github.com/rehbeinjarrod/scorpion/issues/688) story 23: by story 11
- [Touched rows](https://github.com/rehbeinjarrod/scorpion/issues/688) story 27, part a: by story 37, part a
- [Touched rows](https://github.com/rehbeinjarrod/scorpion/issues/688) story 27, part b: by story 37, part b
- [Bind](https://github.com/rehbeinjarrod/scorpion/issues/137) story 11: by story 17

## Implementation Decisions

### The order and the rules

- **Where the rules live.** In the `finish-build` skill, with the other steps that follow the code review. They were built in the repo's `AGENTS.md`, and [#799](https://github.com/rehbeinjarrod/scorpion/issues/799) moves them. `review-ledger` states only how it proves what it hands back.
- **`mutate` moves before the proof, and nothing else moves.** `comment-sicko` still comes before `mutate`, and the evals still come last. The ledger agent edits only ledgers, which `mutate` doesn't read, so its commit can't make a mutation run stale.
- **Another proof is triggered by a commit, not by its paths.** Rows mutate Markdown as well as code, so a list of folders would miss some. `specs pinned --base` itself works out what a commit touched.
- **The eval-fix rule is folded in.** [Changed cases](https://github.com/rehbeinjarrod/scorpion/issues/761) story 23 asks for another proof after a fix that follows a failing case. That spec hasn't landed, so it can't be superseded here; the new rule includes its case, and its story still holds.
- **What the implementing session may edit in a row** is the name and file of a test it renamed or moved, the file of mutation text it moved, and mutation text it reworded, with the replacement where that repeats the old words. It adds and removes no test, and leaves the class, clause and deletion alone.
- **Those rows reach the judge with no new code.** An edited row already has the cause `row-edited`, which a proof can't settle.
- **A deleted test or deleted text stays red.** None of the five builds had one. The commit message declares it.

### The record of a passing tree

- **What is recorded** is the commit a full check passed on, with a clean tree. One record, replaced by the next pass.
- **Who writes it**: the `check` command when every step passes, and the hook's own run. Only a real run of every step writes it.
- **Who reads it**: the `Stop` hook alone. `pre-push` and CI never do.
- **Where it lives**: in the git folder of the checkout, so a worktree has its own.
- **It is a file an agent could write by hand.** That is no weaker than today, where an agent can push its branch to silence the hook. `pre-push` and CI stay the gates that don't trust it.
- **It doesn't notice a change outside the commit**, such as reinstalled packages. `pre-push` covers that before anything leaves the machine.
- **The order inside the hook**: clean and not ahead is silent, as now; then clean and at the recorded commit is silent; then `node_modules` missing blocks; then the steps run.

### The hook's time limit

- **300 seconds in the settings.** Passing runs took 89 to 120 seconds against a limit of 120.
- **The hook stops itself a little short of that**, ends the steps still running, and blocks with a reason that names the steps that hadn't finished. The build picks how short.
- **The limit is an input to the check's entry function**, as the step list is, so a test can set a short one.
- **Folders a stopped step leaves behind** are the sweep's to remove, as [#707](https://github.com/rehbeinjarrod/scorpion/issues/707) decided.

### Surroundings

- **A Markdown block** is the innermost of: a paragraph, a table row, a fenced block, a list item with its nested items, or a heading. The Markdown parser the repo already shares finds it.
- **Text that spans blocks** takes every block it overlaps, as text in TypeScript takes every top-level statement it overlaps.
- **The cause and its handling are unchanged**: `mutation-surroundings`, left to judge.
- **The glossary's Touched row entry** already says "what surrounds its mutations", and stays as it is unless the build finds it misleads.

### The ledger agent's proof

- **`review-ledger` gains one optional input, given rows**: the JSON of a `specs pinned --base` run on the commit it is reviewing.
- **It skips the proof only when all three hold**: it was given rows, it was given that result, and it wrote no row change.
- **`specs check` always runs.** It takes seconds.

### Order of the tickets

1. The record of a passing tree and the hook's limit.
2. Narrower Markdown surroundings, with the replay.
3. `review-ledger`'s optional proof result, with its eval case.
4. The build rules: the order, another proof, what the implementer edits, and handing over the proof's JSON.

The first three are independent. The fourth names the third's input.

### Requirements, glossary and ADRs

- No requirement changes. REQ-0014 still holds: a turn that ends red is blocked.
- No new glossary term.
- No ADR: each decision here can be reversed at little cost.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, its exit code and the files it leaves. None reads the record's format or calls the surroundings code directly.
- Seams, agreed with the operator, each one that exists already:
  - **`runCheck`**, with `check` and `hook stop`, against a temporary git repo with fake steps. Prior art: `tests/check-stop-hook.test.ts` and `tests/check.test.ts`.
    - A passing `check` on a clean tree, then `hook stop`: silent, and no step ran.
    - A passing hook run on a clean tree, then the hook again: silent, and no step ran.
    - Not skipped: after a red run, on a dirty tree, with an untracked file, after a new commit, and in another checkout of the same repo.
    - A passing `check` on a dirty tree records nothing.
    - A slow fake step with a short limit: the hook blocks, names the unfinished step, records nothing, and the step's process has ended.
    - The existing tests still pass unchanged, as proof that the earlier rules hold.
  - **The settings file read in place**, for the 300-second limit. Prior art: the wiring tests in `tests/check-stop-hook.test.ts`.
  - **`runSpecs`** with `pinned --base`, against a temporary git repo. Prior art: `tests/specs-pinned-base.test.ts`.
    - An edit in the mutation's own paragraph, table row, fenced block and list item each touches the row, with the cause `mutation-surroundings`.
    - An edit in a nested item touches the row of its parent item's mutation.
    - An edit in another paragraph, another table row and a sibling list item of the same section each leaves it untouched.
    - Text that spans two blocks is touched by an edit in either.
    - The existing TypeScript and other-file cases, unchanged.
  - **The text of rules files and skills**, for the rules a ledger row needs held. Prior art: `tests/committed-docs.test.ts` and `tests/review-ledger-skill.test.ts`.
  - **Eval cases**, for judgement. Prior art: `evals/cases/review-ledger/`, `tests/eval-graders.test.ts` and `tests/eval-case-scaffolds.test.ts`. By the build rule, the ticket that adds the case runs it.
- **An agent following the build rules** is scored by eval cases on `finish-build`, in #791, #792 and #793, once [#799](https://github.com/rehbeinjarrod/scorpion/issues/799) has moved the rules there. Until then only the rules' text is pinned.
- **The replay** is a one-off event, a `done` row with its PR as evidence.

## Out of Scope

- Letting `pre-push` or CI skip a recorded tree.
- Skipping the hook's check while a background agent or command is running. Whether the hook can see that wasn't confirmed, and the record covers a wait on an unchanged commit.
- Making `check` itself faster, or dropping steps from the hook's run.
- Settling a row listed only for its surroundings by its proof alone.
- Running `specs pinned --base` and `mutate` side by side.
- Warning when the temp folder is near its quota, which is [#775](https://github.com/rehbeinjarrod/scorpion/issues/775).
- Letting the implementing session edit a row whose test or mutated text its diff deleted.

## Further Notes

- **The evidence is five builds on two days**, 26 and 27 December 2026, each recorded as a comment on #742 with its timeline taken from commits and the session transcript.
- **What the changes should save, by those builds' own times.** The repeated hook runs cost 3 to 7 checks a build. The wide surroundings cost most of a 14 to 16 minute ledger pass in three builds. The second proof cost 6 minutes in two. None of these is measured after the change; the replay measures the second.
- **The hidden failures had a second cause.** In #764 a full temp folder, not a row, produced the false red that hid a real one. [#772](https://github.com/rehbeinjarrod/scorpion/issues/772) to [#775](https://github.com/rehbeinjarrod/scorpion/issues/775) deal with that.
- **One-offs left out**: a `mutate` run started with `npm run -s`, a faulty wait command, and a proof run twice by mistake.
- **Not known**: how much a hook's check slows the proof or the evals it runs beside. The record removes most of those overlaps, so this spec doesn't measure it.

