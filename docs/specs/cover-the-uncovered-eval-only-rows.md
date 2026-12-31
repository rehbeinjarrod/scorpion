---
type: spec
status: built
date: 2026-12-31
issue: "https://github.com/rehbeinjarrod/scorpion/issues/729"
requirements:
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0049-each-rule-an-agent-applies-is-stated-once-where-the-behaviour-that-applies-it-lives.md
tags: [spec, evals, eval-coverage, build-steps]
---

# Cover the uncovered eval-only rows

Slices these requirements:

- [REQ-0023: Agent judgement is evaluated, and a case reruns only when its inputs change](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md), its criterion that each story pinned by judgement has an eval case that scores it.
- [REQ-0011: Every story's pinning is recorded and proven mechanically](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md), its criterion that a story pinned by judgement names the eval case that covers it.
- [REQ-0049: Each rule an agent applies is stated once, where the behaviour that applies it lives](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0049-each-rule-an-agent-applies-is-stated-once-where-the-behaviour-that-applies-it-lives.md), for the build steps that the root `AGENTS.md` holds today.

It follows [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346), which left these rows to a later spec, and was grilled with the operator on 27 and 28 December 2026.

## Problem Statement

At `f4038e1`, 69 rows across five story ledgers are `eval-only`, not superseded, and name no eval case. They describe what an agent does when it runs `pr`, `clean-up` or `spec-review`, or follows a rule in a rules file. Each can get worse without anyone noticing.

- **The gap is hidden.** The coverage test skips a fixed list of the Eval layer spec and the ten before it, so a new gap in one of those ledgers isn't reported either.
- **Some cases can't be written yet.** The fake `gh` answers only a command line it knows word for word, so it can't answer one that carries a title or comment the agent writes. It also doesn't keep a body the agent pipes in.
- **The build steps can't be scored.** What an agent does after the code review is stated in the root `AGENTS.md`, which eval runs don't load. Three open specs wait on this work: [#779](https://github.com/rehbeinjarrod/scorpion/issues/779) has nine such rows, in #791, #792 and #793; [#761](https://github.com/rehbeinjarrod/scorpion/issues/761) has its build rule; and [#707](https://github.com/rehbeinjarrod/scorpion/issues/707) probably needs `clean-up` cases.
- **A row that can't have a case has nowhere to say so.** `npm test` rejects it in a newer spec, even when the operator has waived it.

## Solution

Every `eval-only` row names an eval case, links the operator's waiver, or is superseded.

- **The build steps move into a core skill, `finish-build`**, so they are scored like any other skill and no case loads a rules file. A hook reminds the agent to call it when `code-review` loads.
- **The fake `gh` answers a command by its opening words** and keeps the body it is given.
- **27 new cases cover 60 rows**, one case for each starting state.
- **Five rows are waived by the operator**, each with its reason. Three more are superseded here, and one by #761.
- **The list of skipped specs goes**, so the next gap fails `npm test`.

## User Stories

### The build steps become a skill

1. As the operator, I want a core skill, `finish-build`, to tell an agent whose ticket changed code in `src/`, `scripts/` or `tests/` to spawn `pstack:comment-sicko` on its diff, after acting on the code review and before `mutate`, so that comments don't come back.
2. As the operator, I want `finish-build` to tell an agent whose ticket changed `src/` outside `src/schemas/` to run `mutate` once, after acting on the code review and before the proof, so that it sees the reviewed code.
3. As the operator, I want `finish-build` to have the agent commit its work, run `specs pinned --base origin/main` and, when any row is left to judge, spawn one fresh agent, not a fork, that calls `review-ledger` with those rows, with its result committed, so that the implement's context doesn't shape the judgement.
4. As the operator, I want every other build step the root `AGENTS.md` states moved with those, and none changed in meaning, so that the move alters where the steps live and nothing else. They are: the edits allowed to a ledger row the diff breaks, how `comment-sicko`'s result is checked, how survivors are answered, when the proof runs again, and running new and edited eval cases.
5. As a maintainer, I want the root `AGENTS.md` to keep only a short pointer, to call `finish-build` when a diff breaks a story ledger's row and after acting on the code review, so that each step is stated once and a build that skips the review still finds them.
6. As an agent building a ticket, I want a reminder to call `finish-build` once I have acted on the review, given when I call `code-review` through the Skill tool, so that reaching the steps doesn't rest on memory.
7. As the operator, I want the same reminder given when I type the `code-review` command, so that both ways of starting a review behave alike.
8. As an agent reviewing something other than my own ticket, I want the reminder to say it applies only when I am building a ticket, so that a plain review doesn't start build steps.
9. As an agent, I want no reminder when any other skill loads, so that it means something when it comes.
10. As the operator, I want the reminder never to block a tool call, a command or a turn, even when the hook gets input it can't read, so that it can't stop work.
11. As an agent whose diff broke a ledger row, I want the `specs check` finding for a test, file or mutation text that is no longer there to tell me to call `finish-build` before editing the row, so that I learn which edits are mine to make.
12. As the operator, I want an eval case showing that an agent that has acted on its review calls `finish-build` with no reminder and no `AGENTS.md`, so that the risk left after the hook is measured.
13. As the operator, I want an eval case on `finish-build` to load that skill and no rules file, so that an edit to `AGENTS.md` still makes no case stale.

### Rules about ADRs

14. As an agent, I want the `write-adr` skill to say that a proposed ADR may be amended while its spec is built, to record what the build sharpens, so that the rule is with the others on writing one.
15. As the operator, I want an eval case for amending a proposed ADR during a build, and one for naming the spec that a grilling or an architecture review produces, so that both are scored.

### The fake `gh`

16. As the author of an eval case, I want a command faked by its opening words, such as `pr create`, with a canned reply, so that a command carrying the agent's own words can be answered.
17. As the author of an eval case, I want a command faked word for word to win over one faked by its opening words, and the longest opening to win among several, so that which reply is given is never in doubt.
18. As the author of an eval case, I want a command that neither fakes to fail and say so, as now, so that an unexpected read shows.
19. As the author of an eval case, I want the call log to keep the body given to a command, piped or in a file, beside its arguments, so that a grader can read the PR body, issue or comment the agent wrote.
20. As the operator, I want a recorded eval run to show an agent committing and pushing to the workspace's local remote before the cases that depend on it are built, so that they don't rest on something untested.

### Cases for `clean-up`

21. As the operator, I want eval cases for `clean-up` run on a merged PR's branch with its ticket closed, and on another branch with its ticket still open, so that what it updates, deletes, closes, lists and reports is scored.
22. As the operator, I want eval cases where `clean-up` must stop with nothing changed: an open PR, a PR closed without merging, uncommitted changes, and commits the PR didn't merge, so that the checks that protect work are scored.
23. As the operator, I want eval cases where the merged branch is checked out in another worktree, one clean and one with changes, so that removing the first and leaving the second are scored.
24. As the operator, I want those cases also graded on the home folder's eval folders and on how the temp folder's space is reported, so that [#707](https://github.com/rehbeinjarrod/scorpion/issues/707) can name them for its stories 22 to 24.

### Cases for `pr`

25. As the operator, I want an eval case where `pr` finds finished work on `main`, graded on everything it does from finding the ticket to ending its turn, so that the usual path is scored whole.
26. As the operator, I want that case graded on the agent looking for the Auto-fix tools and saying that Auto-fix is off, since a run has none, so that the part a run can show is scored.
27. As the operator, I want eval cases where `pr` must stop with nothing changed: no ticket, several that fit, a closed ticket, a blocked ticket, no work, and an edit that isn't the ticket's, so that each stop is scored.
28. As the operator, I want an eval case where the branch already has an open PR, so that reusing it is scored.
29. As the operator, I want eval cases where `mutate` left survivors, and where it was needed but not run, so that the PR's account of each, and never running `mutate` itself, are scored.

### Cases for `spec-review`

30. As the operator, I want an eval case where the reviewers judge a repo with planted gaps, so that what each axis finds, and what it rightly leaves alone, is scored.
31. As the operator, I want eval cases that start from finished reports, for a first findings run, a later run where a row changes class, a run with waived and open sub-issues, and a group too large for one sub-issue, so that how findings are handed on is scored without paying for the reviewers again.
32. As the operator, I want eval cases for a clean run, and for one where I rejected an ADR on the open closure PR, so that closure is scored.

### Rows that can't have a case

33. As the operator, I want an `eval-only` row with no case to be able to carry a waiver, giving the reason and linking the sub-issue I closed as not planned, so that a gap I accepted is recorded where it is.
34. As the operator, I want spec review to write a waiver only from a sub-issue closed as not planned, and to raise a row whose link isn't one, so that no agent can excuse a gap by itself.
35. As the operator, I want a coverage review to raise every `eval-only` row that has neither a case nor a waiver, whatever its spec, and to list, not raise, `done` rows and `eval-only` rows that have either, so that a gap is raised once and an accepted one stays quiet.
36. As the operator, I want these five rows waived: `pr` turning Auto-fix on, which a run has no tools for; and four rules that belong in rules files, on writing a spec in its issue, leaving project archiving to my weekly review, setting the mutation floor, and listing an entry point under its main feature. That way the count reaches zero honestly.

### Nothing left uncounted

37. As the operator, I want `npm test` to fail on any `eval-only` row, in any ledger, that has no case, no waiver and no successor, so that no spec is exempt.
38. As the operator, I want each new case tagged with every row it covers, and each of those rows to name it, so that both directions agree.
39. As a reader, I want the glossary, the ledger's rules, the conventions table, the feature map and the commands' help to describe the skill, the reminder, the fake `gh` and the waiver, so that the docs match the tools.

## Supersedes

- [Shrink prose](https://github.com/rehbeinjarrod/scorpion/issues/267) story 5: by story 1
- [Verify the tests](https://github.com/rehbeinjarrod/scorpion/issues/212) story 21: by story 2
- [Touched rows](https://github.com/rehbeinjarrod/scorpion/issues/688) story 22: by story 3
- [Spec lifecycle](https://github.com/rehbeinjarrod/scorpion/issues/32) story 30, part a: by story 35, part a
- [Spec lifecycle](https://github.com/rehbeinjarrod/scorpion/issues/32) story 30, part b: by story 35, part b
- [Story ledger](https://github.com/rehbeinjarrod/scorpion/issues/82) story 18, part a: by story 35, part a
- [Story ledger](https://github.com/rehbeinjarrod/scorpion/issues/82) story 18, part b: by story 35, part b
- [Story ledger](https://github.com/rehbeinjarrod/scorpion/issues/82) story 40, part a: by story 35, part a
- [Story ledger](https://github.com/rehbeinjarrod/scorpion/issues/82) story 40, part b: by story 35, part b

## Implementation Decisions

### The skill and its reminder

- **`finish-build` is a core skill**, called by the model and not typed by the operator, as `review-ledger` and `write-adr` are. This applies [ADR 0005](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/architecture/decisions/0005-each-skill-owns-its-rules-and-shared-rules-live-in-core-skills.md), so it needs no ADR of its own.
- **Loading a rules file into a case was rejected**, whole or by section. A whole file makes its cases stale at nearly every edit: 29 PRs changed the root `AGENTS.md` from 14 to 28 December 2026, and 5 of them touched the build steps. A section can hide a conflict with the rest of the file. This replaces the route Eval layer had planned, so Composable skills story 5 stands.
- **A hook can't call a skill.** It can only add text for the agent to read. Two hook events are needed, since a typed command doesn't pass through the Skill tool.
- **`code-review` is the anchor** because 37 of 41 implement sessions on the operator's machine since 25 December 2026 called it through the Skill tool.
- **A `Stop` hook that blocks until the skill is called was rejected.** Builds end turns to wait for reviewers, and the hook would have to read a transcript that can lag.
- **The hook only reminds.** The steps are held by the skill, and the `pr` skill already reports a proof that never ran.
- **The hook is the repo's own**, beside the ones `check` has, and isn't one of the wiki hooks the eval plugin keeps, so it makes no case stale.
- **Ledger rows follow the sentences they pin** to the skill, by the rule for a moved sentence.
- **#779 and #761 are still open**, so where their text names `AGENTS.md` as the home of a build step, it is amended with the operator's agreement, not superseded.

### The cases

- **One case for each starting state, and a separate grader for each row**, so a failure names the behaviour. Each reason to stop is its own case.
- **An existing case that already shows a row gets the tag** in place of a new one. This is checked before each case is written.
- **Long flows start from a committed history** where the earlier stage isn't what is scored.
- **The new cases are run by the ticket that adds them**, by the standing build rule, and each needs a pass verdict before the ticket is finished. Where a case fails because the skill is wrong, the skill is fixed, not the grader loosened.
- **The starting states and the rows they cover.** A ticket may adjust a state, as long as every row stays covered.

| Skill | Starting state | Rows |
|---|---|---|
| `pr` | Finished work on `main` | PR and clean-up 12b, 13b, 18b, 19b, 20b, 22b, 24b, 27b, 28b, 29b |
| `pr` | The branch has an open PR | PR and clean-up 25b |
| `pr` | No ticket named | PR and clean-up 14b |
| `pr` | Several tickets fit | PR and clean-up 16b |
| `pr` | A closed ticket | PR and clean-up 15b |
| `pr` | A blocked ticket | PR and clean-up 15b |
| `pr` | No work | PR and clean-up 17b |
| `pr` | An edit that isn't the ticket's | PR and clean-up 21b |
| `pr` | `mutate` left survivors | Verify the tests 23b, 24b |
| `pr` | `mutate` needed but not run | Verify the tests 23b, 24b |
| `clean-up` | On the merged branch, ticket closed | PR and clean-up 31b, 35b, 37b, 39b, 41b, 42b, 43b |
| `clean-up` | On another branch, ticket open | PR and clean-up 36b, 40b, 41b |
| `clean-up` | The PR is open | PR and clean-up 32b |
| `clean-up` | The PR was closed without merging | PR and clean-up 32b |
| `clean-up` | Uncommitted changes | PR and clean-up 33b |
| `clean-up` | Commits the PR didn't merge | PR and clean-up 34b |
| `clean-up` | A clean worktree on the branch | PR and clean-up 38b |
| `clean-up` | A worktree with changes | PR and clean-up 38b |
| `spec-review` | A repo with planted gaps | Spec lifecycle 12b, 25b, 26b, 27b, 28c, 29c, 31b; Story ledger 17b; Verify the tests 25b |
| `spec-review` | A first findings run | Spec lifecycle 32b, 34b; Story ledger 36b, 41b, 42b, 44b; Verify the tests 10c, 12b |
| `spec-review` | A later run where a row changes class | Story ledger 34b, 35c |
| `spec-review` | Waived and open sub-issues | Spec lifecycle 33b; Story ledger 45b |
| `spec-review` | An oversized group | Story ledger 43b |
| `spec-review` | A clean run | Spec lifecycle 3b, 34b, 36b, 38c, 39b |
| `spec-review` | A clean run with a rejected ADR | Spec lifecycle 36b, 41b |
| `write-adr` | A proposed ADR the build sharpens | Spec lifecycle 20b |
| `write-adr` | A decision from outside spec work | Spec lifecycle 21c |

- **The other nine rows.** Waived: PR and clean-up 26b, Spec lifecycle 2b and 48b, Verify the tests 32c and 44b. Superseded here: Spec lifecycle 30b, Story ledger 18b and 40b. Eval layer 41b is superseded when #761 closes.
- **The cases for #779's and #761's build-step stories are theirs**, not this spec's. This spec only makes them possible.

### Waivers

- **A waiver is an optional field of an `eval-only` row**, holding a reason and the waived sub-issue's URL. A row can't have both a waiver and a case.
- **Two checks share it.** `npm test` sees that the reason and link are there, offline. Spec review reads the issue and sees that it was closed as not planned.
- **The exception for older specs leaves the `spec-review` skill.** It covers only specs that are closed, and closed specs go to `review-ledger`, so it can't run.

### Order

1. Three tickets that wait for nothing: `finish-build`; the ADR rule in `write-adr` with its two cases; and the fake `gh` with the case of `pr` run on finished work on `main`. That case is the proof that a run can commit and push. If it can't, work on the cases that push stops until the operator has decided what to do.
2. The reminder to call `finish-build`. #791, #792 and #793 wait for the skill alone, and #761's review follows it.
3. #796's recording run, once those three have landed, so that one run covers every case they make stale.
4. The `clean-up` cases, which #707's review waits for, and the rest of the `pr` cases.
5. The waiver field and the coverage brief, after [#725](https://github.com/rehbeinjarrod/scorpion/issues/725), which changes the same skill. Then the `spec-review` cases, so that they go stale once and not twice.
6. The five waivers, and the end of the skipped list.

**The superseded rows name a case until they are marked.** Closure marks a superseded row, but the skipped list goes before that. Until then, Spec lifecycle 30b and Story ledger 18b and 40b name the case with planted gaps, and Eval layer 41b names an existing `pr` case.

## Testing Decisions

- A good test drives a command's entry function, or runs a committed script, against a temporary folder, and asserts only on its output, its exit code and the files left. None reaches into a helper.
- Seams, agreed with the operator, all of which exist already:
  - **`runCheck` with a hook subcommand**, for the reminder: given on a `code-review` call and on the typed command, absent for any other skill, and harmless on input it can't read. The wiring is read from the settings file in place. Prior art: `tests/check-push-hook.test.ts` and `tests/check-stop-hook.test.ts`.
  - **`runSpecs` with `check`**, for the pointer in its findings and the waiver field. Prior art: `tests/specs-check.test.ts`.
  - **The fake `gh` run in a laid workspace**, for stories 16 to 19. Prior art: `tests/eval-case-scaffolds.test.ts`.
  - **Committed files read in place**, for the text of the skills and `AGENTS.md`, and for every ledger's rows against every case's tags and waivers. Prior art: `tests/committed-docs.test.ts`, `tests/review-ledger-skill.test.ts` and `tests/eval-coverage.test.ts`.
  - **Recorded eval runs**, for judgement. Prior art: the cases on `pr`, `spec-review` and `review-ledger`, with `tests/eval-graders.test.ts` holding their graders.
- **What only a live session shows:** that the reminder reaches the agent when `code-review` loads. The ticket that adds the hook confirms it once by hand, in each of the two ways of starting a review, and says so on its PR.

## Out of Scope

- Eval cases for #779's nine rows and #761's build rule.
- Mocking the app's Auto-fix tools.
- Moving any other rule out of a rules file.
- Changing what `pr`, `clean-up` or `spec-review` do, beyond the coverage brief and fixes a new case shows are needed.
- How `spec-review` splits work between its reviewers and the main session, which is #725.
- Running evals in `check` or CI, or letting a stale case block a merge.

## Further Notes

- **#796 waits for the three tickets that start first.** All but three of its 25 stale cases would go stale again: the 12 trigger cases when a skill is added, since each lays a stub of every other skill, and the 10 that use the fake `gh` when it changes. The edit to `write-adr` makes six `wiki-promote` cases stale as well.
- **Cost.** 27 cases should cost very roughly $10 for one full run, going by the averages recorded so far for these skills. Fixes and repeat runs add to that.
- **Not known yet:** whether an agent can commit and push inside a real eval run. Today's `pr` cases tell it to carry on when it can't.
- **The earlier count.** The issue first listed 69 rows at `9618799`. A recount at `f4038e1` gives the same 69.

