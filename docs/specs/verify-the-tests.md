---
type: spec
status: built
date: 2026-12-09
issue: "https://github.com/rehbeinjarrod/scorpion/issues/212"
requirements:
  - ../requirements/0008-each-built-slice-is-recorded-as-a-fixed-account-of-what-was-authorised.md
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0015-every-checkable-rule-has-one-tested-enforcer.md
  - ../requirements/0017-tests-demonstrably-notice-breakage.md
  - ../requirements/0020-checks-are-fast-enough-for-where-they-bind.md
  - ../requirements/0021-runs-leave-no-residue.md
  - ../requirements/0025-results-are-reproducible-everywhere.md
  - ../requirements/0027-what-the-product-does-is-discoverable-by-feature.md
  - ../requirements/0031-commands-are-machine-readable.md
  - ../requirements/0032-the-product-ships-as-a-plugin-that-installs-and-updates-cleanly.md
tags: [spec, mutation-testing, feature-map, history-check]
---

# Verify the tests

Slice 4 of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 4: write the verify-the-tests spec issue](https://github.com/rehbeinjarrod/scorpion/issues/196), from the decisions in [Slice 4: what verifying the tests adds](https://github.com/rehbeinjarrod/scorpion/issues/194), refined by its grilling.

## Problem Statement

The repo's checks bind, but nothing checks that the tests behind them would notice a break:

- **"Pinned" is an opinion.** A story is pinned when a named test fails if what the story names is deleted. Today a reviewer decides that by reading the test, so two reviews can disagree. The ledgers' `mutation` column is empty on all 299 `test` and `enforcer` rows.
- **Code can change without a test noticing.** A trial StrykerJS run left 894 survivors in `src/` outside `src/schemas/`. In a random sample of 100 survivors from all of `src/`, an agent judged 28 worth killing.
- **Tests use only the examples someone thought of.** Nothing tries varied input on the wiki commands that rewrite files or judge grounding.
- **Nothing lists what a user can get done.** Commands, hooks and skills are each documented, but not the features they make up.
- **Some rules about change have no enforcer.** An accepted ADR or a landed spec can be edited, and shipped plugin content can change without a version bump.

## Solution

1. **Ledger mutations**: each row holds runnable versions of its `deletion`, and `specs pinned` proves the row's named tests catch them.
2. **StrykerJS**: `mutate` lists the survivors on a branch's changed lines, and a weekly run holds a floor over the whole scope.
3. **Properties**: three fast-check properties on the wiki commands, in `npm test`.
4. **Feature map**: one tested file per feature.
5. **History check**: `history check` compares a branch with its base, and fails on a forbidden change to an ADR or landed spec, or a missing plugin version bump.

The repo is carried along: every `test` and `enforcer` row gets its mutations, the existing survivors are triaged, and the earlier ledgers are re-reviewed.

| Part | In `check`? | Where it runs |
|---|---|---|
| Ledger mutations | Only a staleness check, in `specs check` | Spec review, for its own spec's ledger; weekly in CI, for all |
| StrykerJS | No | At the end of building a ticket; weekly in CI, in full |
| Properties | Yes, in `npm test` | Wherever `check` runs |
| Feature map | Yes, in `npm test` and `docs check` | Wherever `check` runs |
| History check | No | CI, on every PR |

## User Stories

### Ledger mutations

1. As the operator, I want a ledger row's `mutation` to be a list of runnable versions of its `deletion`, each with a file, the exact text to change and its replacement, so that anyone can rerun the claim that the story is pinned.
2. As the operator, I want `specs pinned` to apply each mutation on its own and run the row's named tests, so that a command decides what is pinned, not a reader.
3. As the operator, I want a mutation that none of the row's named tests catches to be a finding, so that a test that only looks related doesn't count.
4. As the operator, I want a named test that catches none of the row's mutations to be a finding, so that a row names only the tests that pin it.
5. As an agent, I want a named test that doesn't run, or fails before any mutation is applied, to be a finding, so that a broken test is never taken for one that caught something.
6. As an agent, I want to run `specs pinned` on one ledger or on all of them, so that I check only what I changed.
7. As an agent, I want findings as JSON that name the ledger, row and mutation or test, with exit 1 when there are any, so that I can act on them as I do for `specs check`.
8. As an agent, I want `specs check` to report a mutation whose text doesn't appear exactly once in its file, so that the PR that makes a mutation stale also fixes it.
9. As the operator, I want the ledger schema to require mutations on every row that names tests, and none on any other row, so that a new row can't skip the proof.
10. As the operator, I want spec review's coverage reviewer to write the mutations with each row, and the skill to run `specs pinned` on that ledger, so that each review proves its rows.
11. As the operator, I want the spec rules and the skill to say that a mutation removes what `deletion` describes and no more, and that one that doesn't is corrected, so that no row passes by breaking something else, such as the file's syntax.
12. As the operator, I want a fair mutation that the named tests miss to be a coverage finding, so that the test gets fixed.

### A throwaway clone

13. As an agent, I want `specs pinned` and `mutate` to change files only in a throwaway clone, so that a run that dies leaves my checkout as it was.
14. As an agent, I want the clone to hold my files as they stand, uncommitted and untracked ones included but not ignored ones, so that I can check work before committing it.
15. As the operator, I want each run to keep its temporary files beside the clone and remove both when it ends, so that nothing is left behind in the repo or the system temp folder.
16. As the operator, I want a clone left by a killed run to be one `npm run temp -- sweep` removes, so that the existing clean-up covers it.

### StrykerJS on a branch

17. As an agent, I want `npm run mutate -- --base <ref>` to mutate only the lines changed since the merge base with `<ref>`, so that a run takes minutes and shows only survivors I can act on.
18. As an agent, I want it to say there is nothing to mutate, and exit 0, when no line in scope changed, so that a docs or tests change costs nothing.
19. As an agent, I want each survivor listed with its file, line, original and replacement, along with each mutant no test reaches, so that I can judge it without opening a report.
20. As the operator, I want survivors on a branch never to fail the command, so that nobody writes a poor test to reach a score.
21. As the operator, I want the root `AGENTS.md` to tell an agent whose ticket changed `src/` outside `src/schemas/` to run `mutate` after acting on the code review, before finishing, so that it sees the final code.
22. As the operator, I want that rule to say the agent kills each survivor, simplifies the code, or gives a reason in its final message, with no suppression comments, so that each one is answered and slice 5 has no more comments to prune.
23. As a reviewer, I want the `pr` skill to list the remaining survivors and their reasons in a `## Survivors` section, or say that `mutate` was needed but not run, so that I can judge the reasons.
24. As the operator, I want the `pr` skill not to run `mutate` itself, so that raising a PR stays quick.
25. As the operator, I want survivors never to be spec-review findings, and the spec rules to say so, so that each review can't raise new ones and never converge.

### Weekly run

26. As the operator, I want `npm run mutate` with no base to cover all of `src/` except `src/schemas/`, and exit 1 below a fixed floor, so that weakened tests are noticed even when no source line changed.
27. As the operator, I want a weekly workflow that runs it, so that a full run never slows a PR.
28. As the operator, I want a separate job in that workflow to run `specs pinned` on every ledger, so that a story that stops being pinned after its spec closes is noticed.
29. As the operator, I want each job to upload its report even when it fails, so that I can see why without running it again.
30. As the operator, I want to start the workflow by hand too, so that I can measure the floor or confirm a fix.
31. As the operator, I want a red weekly run to block no PR, so that a moving score doesn't stop unrelated work.
32. As the operator, I want the floor set from two full runs on one commit, taking the lower score rounded down, and raised only by hand, so that it starts from a measured score.

### Properties

33. As the operator, I want a property that changing quote style or whitespace never changes grounding findings, so that formatting alone never raises or hides one.
34. As the operator, I want its partner check that changing a digit does produce a finding, so that code that checks nothing fails.
35. As the operator, I want a property that `lint --fix` twice gives the same files as once, so that a fix never needs another.
36. As the operator, I want its partner check that the fixable findings are gone, so that a fix that does nothing fails.
37. As the operator, I want a property that moving a page there and back restores the page and the links to it, so that `move` loses nothing.
38. As the operator, I want its partner check that the page really moved in between, so that a move that does nothing fails.
39. As an agent, I want the properties to use a fixed seed and 20 runs each, so that a failure repeats and `npm test` stays quick.

### Feature map

40. As a reader, I want one file per feature in `docs/guides/reference/features/`, saying what the user gets, how they use it and what they should see, so that I can find what the repo does from the user's side.
41. As an agent, I want each file's front matter to list its entry points and the tests that pin it, held by a schema, so that I can go from a feature to its code and tests.
42. As the operator, I want a test to fail unless every entry point belongs to exactly one feature, so that a new command, hook or skill can't be left out.
43. As the operator, I want that test to fail when a file names an entry point or test that doesn't exist, so that the map can't rot.
44. As a reader, I want an entry point that serves several features listed under its main one and linked from the others, so that each has one home.
45. As the operator, I want the map to cover the repo's tooling as well as what the plugin ships, so that it is useful before the product has features of its own.

### History check

46. As the operator, I want `history check --base <ref>` to compare a branch with its merge base and report forbidden changes as JSON findings, with exit 1 when there are any, so that rules about change have an enforcer.
47. As the operator, I want it to allow only the ADR moves in the table below, so that an ADR's history can be trusted.
48. As the operator, I want accepting an ADR to change only its `status` and `spec` lines, so that what is accepted is what was reviewed.
49. As the operator, I want superseding an ADR to change only its `status` line, so that the old decision stays readable.
50. As the operator, I want an accepted, rejected or superseded ADR not to be deleted, renamed or otherwise edited, so that its number and text are permanent.
51. As the operator, I want a landed spec not to be deleted, renamed or edited, so that it stays the record of what agents were authorised to build.
52. As an agent, I want to change a link's target in a landed spec or a settled ADR, so that I can move a linked file without breaking `docs check`.
53. As an installed user, I want a PR that changes shipped content under `plugin/` without raising `version` to fail, so that the change reaches me.
54. As an agent, I want changes under `plugin/evals/` to need no version bump, so that eval work doesn't release the plugin.
55. As the operator, I want CI to run it on every PR against `origin/main`, so that no forbidden change is merged with CI green.
56. As an agent, I want the architecture rules to say you can reject an ADR only while it is proposed, and drop an accepted one only by superseding it, so that the rules and the check agree.
57. As an agent, I want the root `AGENTS.md` to say when a lifecycle gets a transition table, so that the next one is decided the same way.

### Carry the repo along

58. As the operator, I want every `test` and `enforcer` row in the landed ledgers given mutations that `specs pinned` passes, so that the old specs meet the new standard.
59. As the operator, I want a row whose tests catch nothing to get its tests fixed in this slice, so that the backfill records no false pins.
60. As the operator, I want the existing survivors, and the mutants no test reaches, triaged folder by folder, so that those worth killing are killed, redundant code is simplified, and the floor holds the rest.
61. As the operator, I want #32 story 8 and Widen 4b to name the history check's tests, so that the only two such rows without a test get one.
62. As the operator, I want #32 story 38b split, so that changing only an accepted ADR's two lines becomes `enforcer` and picking the right ADRs stays `eval-only`.
63. As the operator, I want all 102 `eval-only` rows re-reviewed, moving those this slice can pin and leaving the rest, so that only judgement stays with evals.
64. As an agent, I want the conventions table to carry this slice's new rules, and the rules it gives an enforcer, so that I can see what is held for me.

### Rollout

65. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger and mutations, so that it meets its own standard.

## Implementation Decisions

- **No requirement and no ADR.** This is tooling for building the repo. The closest candidate was the ledger holding its own mutations, which is cheap to reverse: a schema change and a scripted edit.
- **Why StrykerJS doesn't fill the ledger.** It mutates only code, while many stories name a sentence or a table row. Its TAP runner also names the test file that killed a mutant, not the test.
- **Commands.** Two are new, each with an entry function that returns its output and exit code, like the others:

  | Command | Entry function |
  |---|---|
  | `npm run specs -- pinned [<ledger>]` | `runSpecs` (existing) |
  | `npm run mutate [-- --base <ref>]` | `runMutate` |
  | `npm run history -- check --base <ref>` | `runHistory` |

- **Shared code** for git and the clone goes in a new shared folder, `src/git/`. The import rule, its message and the `AGENTS.md` text about it gain that folder. Nothing else about the boundary changes.
- **The clone.** A local clone with the checkout's current files laid over it, and its `node_modules` linked. It and its own temp folder sit in one `scorpion-*` folder in the system temp folder. It must be a real git repo, because some tests ask git what it tracks, and the linked `node_modules` must not show up as untracked there.
- **`mutation` schema.** A list of `{ file, text, replacement }`. `file` is a path inside the repo, held as the ledger's test paths are. `text` isn't empty and differs from `replacement`, which may be empty. `done` and `eval-only` rows, and rows with no tests, keep `null`. While the backfill runs, a row with tests may be `null` too; `specs pinned` skips it, and the last backfill ticket removes that allowance.
- **`specs pinned`.** It first runs each row's named tests unmutated, and each must run and pass. It then applies one mutation at a time, runs only the row's named tests and puts the file back. Tests are matched by file and exact innermost title, as `specs check` reads them. The test process must not inherit the variables Node sets inside a test run, so that the command works when a test drives it.
- **StrykerJS.** `@stryker-mutator/core` and `@stryker-mutator/tap-runner`, pinned exactly at 10.1.1, as dev dependencies.
  - The TAP runner, with per-test coverage, and without the TypeScript checker, which needs TypeScript 6 beside 7 and is untried here with TAP.
  - `inPlace`, inside the clone. Default sandbox mode crashes on TypeScript 7.
  - Scope is `src/` except `src/schemas/`. String mutants stay in.
  - Two tests can't pass on mutated source, and are skipped by name in StrykerJS's configuration only: "the check command reads no environment variable, so none can skip the hook" and "passes when the committed schemas and bundles match a fresh build".
  - `incremental` stays off.
  - No option takes a git ref, so `mutate` builds the list of changed line ranges from git's diff.
- **The trigger is a rule, not a hook.** The implement skill comes from the operator's environment, so the repo can't add a step to it. A `Stop` hook would fire on every turn, and a median run takes about two minutes. The rule is a judgement row in the conventions table.
- **Weekly workflow.** Its own workflow file, on a schedule and by hand, on Node 24 only, with one job for `mutate` and one for `specs pinned`. GitHub's own failed-run notification tells the operator; it opens no issue.
- **Properties.** fast-check, pinned exactly at 4.11.0, as a dev dependency. Each property drives `runWiki` on a temporary folder. The move property leaves out the log and the index, which don't return to what they were.
- **Feature map.**
  - An entry point is any npm script except `prepare`, any subcommand of one, any Claude Code hook in the repo's settings or the plugin, any git hook, and any skill in `.claude/skills/` or the plugin. An npm script with subcommands counts through them.
  - The test finds entry points from the files that define them, not from a second list.
  - Front matter extends the common `doc` fields with the entry points and the tests. Its schema is written in Zod and generated like the others.
  - It starts with nine features: capture and ingest research; ask the research wiki; keep the wiki sound; review and refile the wiki; promote a finding; review and close a spec; keep the repo green; raise a PR and clean up; build the plugin. `specs pinned` belongs to reviewing and closing a spec, and `mutate` to keeping the repo green.
- **ADR moves.** Everything not listed fails:

  | From | To | What may change |
  |---|---|---|
  | new | `proposed` | |
  | `proposed` | `proposed`, `rejected`, or deleted | Anything |
  | `proposed` | `accepted` | The `status` and `spec` lines |
  | `accepted` | `superseded by ADR-NNNN` | The `status` line |
  | `accepted`, `rejected`, superseded | the same status | Link targets |

- **Landed specs.** A new one may be added, and an existing one may change only link targets. A rename counts as a deletion and an addition, for specs and ADRs alike.
- **The transition tables** are data in code, which the check and its tests both read.
- **Plugin version.** Shipped content is everything under `plugin/` except `plugin/evals/`. `version` must be higher than at the merge base. Choosing patch or minor stays judgement.
- **When a lifecycle gets a table.** All three must hold: its status is recorded in a file as one of a fixed set of values; some change between two valid statuses is forbidden; and a check can see the status before and after, and judge the move without knowing who approved it. Wiki pages fail the third, because the wiki is git-ignored and a hook can't tell whether the operator approved. Ledger rows and requirements have no forbidden move today. This goes in the root `AGENTS.md`, with a judgement row in the conventions table.
- **CI.** `history check` is a step of the existing job, on pull requests only. The job already fetches full history.
- **Spec review.** The coverage brief stops asking for a null `mutation`. The skill runs `specs pinned` when it writes the ledger, before it sorts the run as findings or clean, so that an uncaught mutation becomes a finding in the same run.
- **Survivor triage can change shipped code.** A PR that changes the plugin's bundle rebuilds it and raises `version`, which the history check then holds.
- **Docs.** The commands table in `AGENTS.md` gains the new commands and what `specs check` now fails on. **Feature** and **Survivor** are already in the glossary.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or committed text and config read in place.
- **Seam 1 (new): `runSpecs` with `pinned`, on a small temporary git repo with real `node:test` files.** A caught mutation passes; an uncaught one, a named test that catches nothing, and a named test that fails or doesn't run unmutated are findings; one ledger or all; an uncommitted change is seen; the checkout is unchanged and nothing is left behind. Prior art: `specs-closure.test.ts`, and the coverage tests in `toolchain.test.ts`, which run real tests in a throwaway project.
- **Seam 2 (new): `runMutate` on a small temporary project, with real StrykerJS.** Only changed lines are mutated; survivors are listed with exit 0; nothing in scope changed; the floor fails a full run and not a branch run; the checkout is unchanged. Use as few real runs as possible: `npm test` runs in the `Stop` hook, which has a 120-second limit.
- **Seam 3 (new): `runHistory` on a temporary git repo.** Every pair of ADR statuses, new and deleted included, with the expected results written out in the test rather than read from the table in code; a body edit during acceptance and superseding; an edit, rename and deletion of a landed spec; a changed link target passing and changed link text failing; plugin content with and without a raised version, and a change only in `plugin/evals/`. Prior art: `specs-closure.test.ts`.
- **Seam 4 (existing): `runSpecs` with `check`.** Mutation text that is missing or appears twice; a file that doesn't exist; a row with tests and no mutations, once the backfill is done; mutations on a `done` or `eval-only` row. Prior art: `specs-check.test.ts`.
- **Seam 5 (existing): `runWiki` on a temporary folder.** The three properties and their partner checks. Prior art: `wiki-grounding.test.ts`, `wiki-lint.test.ts`, `wiki-move.test.ts`.
- **Seam 6 (existing): committed files read in place.** The feature map against the entry points and tests it names; the weekly workflow and the CI step; the rules in the `AGENTS.md` files; the `pr` and `spec-review` skills; the conventions table. Prior art: `committed-docs.test.ts`, `conventions.test.ts`, `pr-skill.test.ts`, `spec-review-skill.test.ts`, `toolchain.test.ts`.
- The feature map's test also needs a case that fails on an unlisted entry point, on one listed twice, and on a name that doesn't exist, so run its check on altered input as well as on the real files.
- The new import boundary is proved as the others are, in `code-conventions.test.ts`.

## Out of Scope

- A mutation threshold on a PR, and StrykerJS or `specs pinned` in `check`.
- StrykerJS over `src/schemas/`, `scripts/` or `tests/`, and its TypeScript checker.
- Killing every survivor. Some are equivalent to the original code, and others aren't worth a test.
- A check that a survivor's reason is a good one, or that a mutation is a fair version of its `deletion`. Both are judgement.
- Catching a PR that only weakens tests before it merges. `specs check` catches only a named test that is gone; the weekly run notices the rest.
- A property for heading anchors. The repo's slugs come from `github-slugger`, so it would be compared with itself.
- Transition tables for wiki pages, ledger rows and requirements.
- Knowing who approved a move. Only the operator's merge accepts an ADR.
- Pruning comments, and prose that enforcers make redundant: slice 5.
- Eval cases for `eval-only` rows: slice 6. Reviewer agreement across runs: slice 7, which relies on `specs pinned` as its mechanical check of **Pinned**.

## Further Notes

- Rollout order. Steps 2 to 5 don't depend on each other, but 2 and 3 use `src/git/` from step 1.
  1. `src/git/`, the `mutation` schema (still allowing null), the staleness check and `specs pinned`.
  2. `history check`, its CI step, the ADR and lifecycle rules, and the ledger rows it pins (#32 stories 8 and 38b, Widen 4b).
  3. `mutate`, its `AGENTS.md` rule and the `pr` skill's section.
  4. The three properties.
  5. The feature map.
  6. The mutation backfill, one ticket per ledger. Then the schema requires mutations, and the `spec-review` skill starts writing them.
  7. Survivor triage, one ticket per `src/` folder.
  8. The weekly workflow, with its floor set from two full runs.
  9. The re-review of the `eval-only` rows, then spec review on this spec.
- Starting points for the triage, 34 mutants judged worth killing and 13 pieces of redundant code, are listed in [Slice 4: what verifying the tests adds](https://github.com/rehbeinjarrod/scorpion/issues/194).
- The research behind it is pooled in the local wiki page `projects/verify-the-tests.md`. Its findings, restated:
  - If the tests fail on a changed copy of the code, the mutant is killed ([Stryker Mutator](https://stryker-mutator.io/docs/)). The TAP runner treats each test file as one test ([TAP runner](https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/docs/tap-runner.md)).
  - StrykerJS's sandbox mode crashes on TypeScript 7 ([#6111](https://github.com/stryker-mutator/stryker-js/issues/6111)). `inPlace` avoids that by overwriting the working files during the run ([configuration](https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/docs/configuration.md#inplace-boolean)).
  - No source found derives a target score from evidence. Google shows mutants on changed lines at review and computes no codebase score ([Petrović et al.](https://arxiv.org/pdf/2102.11378)), and Sentry runs StrykerJS weekly ([Sentry](https://blog.sentry.io/mutation-testing-js-sdks/)).
  - fast-check makes a new seed each run unless given one ([source](https://github.com/dubzzz/fast-check/blob/v4.11.0/packages/fast-check/src/check/runner/configuration/QualifiedParameters.ts)). Of the mutations property tests caught in one study, 76% were caught within 20 inputs ([Ravi and Coblenz](https://cseweb.ucsd.edu/~mcoblenz/assets/pdf/OOPSLA_2025_PBT.pdf)).
  - A proposed ADR may be reworked; once accepted or rejected it is immutable, and a new one supersedes it ([AWS ADR process](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html)).
- Measured on the operator's machine, six cores and Node 24.18:
  - A full TAP run over all of `src/` took 24 min 58 s at `b391fc1`. The score without `src/schemas/` was 76.34%.
  - A local clone with linked `node_modules` took 0.02 s to make, and all 526 tests passed in it with its own temp folder. One named test took 0.12 s.
- Not established, so the build finds out:
  - StrykerJS inside a clone with linked `node_modules`. The trial ran in a clone with most of its dependencies installed there.
  - How long a full run takes on a GitHub runner: about 1 hour, extrapolated.
  - How much the score moves between two runs on one commit.
  - How long all the ledger mutations take.

