---
type: spec
status: built
date: 2026-12-10
issue: "https://github.com/rehbeinjarrod/scorpion/issues/267"
requirements:
  - ../requirements/0015-every-checkable-rule-has-one-tested-enforcer.md
  - ../requirements/0018-generated-output-never-drifts-from-its-source.md
  - ../requirements/0019-agent-instructions-carry-only-what-no-check-holds.md
  - ../requirements/0022-costly-or-destructive-operations-are-safe-by-default.md
  - ../requirements/0027-what-the-product-does-is-discoverable-by-feature.md
  - ../requirements/0033-hooks-follow-the-hook-protocol-and-are-never-the-sole-enforcer.md
tags: [spec, comments, agent-instructions, command-usage]
---

# Shrink prose

Slice 5 of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 5: write the shrink-prose spec issue](https://github.com/rehbeinjarrod/scorpion/issues/215), from the decisions in [Slice 5: what shrinking prose removes](https://github.com/rehbeinjarrod/scorpion/issues/213) and the refinements in [Slice 5: pool and promote the shrink-prose research](https://github.com/rehbeinjarrod/scorpion/issues/214), refined by its grilling.

## Problem Statement

The repo's checks now hold many of its rules, but the prose and comments written before them are still there:

- **Rules are said twice.** `AGENTS.md` and the rules files repeat what a check already holds. An agent follows a stale instruction file over the code, so each repeat is something that can go wrong.
- **The commands table is a manual.** It takes about 1,100 of the 2,280 words every agent loads from the root `AGENTS.md`.
- **The conventions table mostly lists what nothing enforces.** 123 of its 194 rows say `judgement`, and repeat rules that the rules files give in full.
- **Comments can't be checked.** `src/` has about 1,000 lines of them, `tests/` 540 and `scripts/` 39. Nothing fails when one goes stale. Pruning them is also the main thing the repo waits for before going public.
- **A suppression comment can silence a check.** Only a sentence forbids one for StrykerJS, and nothing forbids one for TypeScript.
- **A hand edit to a generated file is found late,** when the turn ends.
- **Two commands start their longest run when given no arguments.** `npm run mutate` then takes hours, and `npm run specs -- pinned` tries every mutation in every ledger.

## Solution

1. **Comment pruning**: pstack's `comment-sicko` agent goes over all the code once, then over each ticket's diff.
2. **No suppression comments**: a test in `npm test` refuses them.
3. **Guard hook**: an agent's edit to a generated file is refused before it happens.
4. **Safer commands**: `--help` prints a command's usage, and a full `mutate` or `specs pinned` run needs `--all`.
5. **Prose sweep**: a sentence goes when an enforcer holds it and its message says enough. The commands table shrinks to a line per command, and the conventions table lists only enforced rules.

| Part | In `check`? | Where it runs |
|---|---|---|
| Comment pruning | No | Once over the whole repo, then at the end of building a ticket |
| No suppression comments | Yes, in `npm test` | Wherever `check` runs |
| Guard hook | No | Claude Code `PreToolUse`, in this repo only |
| `--help` and `--all` | No | When someone runs the command |
| Prose sweep | No | Once |

## User Stories

### Comment sweep

1. As the operator, I want `comment-sicko` run as it ships on every folder in `src/`, on `scripts/` and on `tests/`, so that the only comments left are those its own exceptions keep.
2. As the operator, I want each sweep ticket to reshape the code `comment-sicko` flags in its folder, so that the code says what the comment had to explain.
3. As the operator, I want reshaping that crosses folders to become its own sub-issue of this spec, so that each ticket stays within its folder.
4. As the operator, I want a ticket to add a test or type when a deleted comment was the only thing stating a behaviour, so that the behaviour is still held and the comment still goes.

### Comments in new code

5. As the operator, I want the root `AGENTS.md` to tell an agent whose ticket changed code in `src/`, `scripts/` or `tests/` to spawn `pstack:comment-sicko` on its diff, after acting on the code review and before `mutate`, so that comments don't come back.
6. As the operator, I want that rule to say that no comment in this repo defines a public API contract, so that `comment-sicko`'s exception for those keeps nothing here.
7. As the operator, I want the rule to say how the spawning agent checks the result: undo any change that isn't to a comment, restore a comment only with proof that one of `comment-sicko`'s own exceptions applies, and reject a flag only when it is factually wrong, with the reason in the final message, so that mistakes are caught without softening the judge.
8. As the operator, I want the rule to say to fix what it flags within the diff, and to add a test or type for behaviour that only a deleted comment stated, so that new code meets the sweep's standard.
9. As an agent without pstack installed, I want the rule to say to note that in my final message and carry on, so that a missing plugin never stops work.

### No suppression comments

10. As the operator, I want `npm test` to fail on an `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` or `Stryker disable` comment in `src/`, `scripts/` or `tests/`, so that nobody silences a check instead of fixing the code.
11. As an agent, I want the failure to name the file and line and say to fix the cause, so that I know what to do.

### Guard hook

12. As an agent, I want my `Edit` or `Write` to a file in `schemas/` or `plugin/dist/` refused, so that I don't do work the next build throws away.
13. As an agent, I want the refusal to say to change the source and run `npm run build`, and where the source is, so that I can make the change properly.
14. As an agent, I want the guard to ignore shell commands, so that the build still works.
15. As an agent, I want an edit let through when the guard crashes or can't read its input, so that a broken guard never blocks its own fix.
16. As the operator, I want the guard left out of the shipped plugin, so that it applies only to this repo.

### Safer commands

17. As an agent, I want `--help` on `check`, `docs`, `history`, `mutate`, `specs`, `temp` and `wiki`, alone or after a subcommand, to print the command's usage and exit 0 without doing anything else, so that I can read the detail `AGENTS.md` no longer carries.
18. As an agent, I want `npm run mutate` with neither `--base` nor `--all` to print its usage and exit 2, so that I can't start a run of several hours by leaving something out.
19. As the operator, I want `npm run mutate -- --all` to cover the whole scope and hold the floor, as a run with no base does today, so that nothing is lost.
20. As an agent, I want `npm run specs -- pinned` with neither a ledger nor `--all` to print its usage and exit 2, and `--all` to cover every ledger, so that the two long commands work the same way.
21. As an agent, I want `--all` given with `--base`, or with a ledger, to be a usage error, so that a contradictory command never picks one for me.
22. As the operator, I want the weekly workflow to pass `--all` to both, so that it still covers everything.
23. As an agent, I want the root `AGENTS.md` to say that a command whose full run is costly needs `--all` for it and prints its usage when given no scope, so that the next such command does the same.

### Prose sweep

24. As an agent, I want a sentence deleted only when its enforcer runs locally by the end of my turn, and its message gives the fix and any purpose or exception the sentence gave, so that I lose nothing I need.
25. As the operator, I want a message that says too little improved before its sentence goes, so that the sweep makes the checks better too.
26. As an agent, I want one short sentence kept where the enforcer runs only in CI or weekly, or where finding out late means redoing the work, so that I'm told in time.
27. As an agent, I want judgement rules kept, so that I still know what nothing checks.
28. As the operator, I want whole sentences deleted rather than condensed, outside the commands table, so that a rewrite doesn't change what a rule means.
29. As an agent, I want the commands table in the root `AGENTS.md` to have one line per command, saying what it does and, when that isn't obvious, when to run it, so that I can find every command quickly.
30. As an agent, I want detail cut from the table moved into that command's usage text when it isn't already there, so that it is still written down.
31. As an agent, I want the root `AGENTS.md` to say that `--help` gives a command's detail, so that I know where to look.
32. As the operator, I want the sweep to cover the four `AGENTS.md` files and `docs/agents/` in full, and in skills only the sentences story 24 allows, so that no skill gets worse before evals can show it.
33. As the operator, I want each sweep PR to list every sentence it deletes, what now holds it and the message an agent would see, so that I can judge each one.

### Conventions table

34. As an agent, I want the conventions table to list only enforced rules, each with its enforcer and the tests that prove it, so that it shows what is held for me.
35. As the operator, I want the table's test to fail on a row that says `judgement`, so that they don't come back.
36. As the operator, I want each judgement row's rule found in a rules file, or added to the nearest one, before its row goes, so that no rule is lost.
37. As the operator, I want the root `AGENTS.md` to say that when I correct an agent, it fixes the mistake and gives the rule the strongest enforcer that works and a row in the table, or, when no check can hold the rule, puts it in the nearest rules file, so that each correction has one home.

### Carry the repo along

38. As the operator, I want the ledger row of each deleted sentence to point at whatever still holds its story, so that no story stops being pinned.
39. As the operator, I want the earlier ledgers' rows updated as listed under Implementation Decisions, so that they describe the repo as it now is.
40. As the operator, I want all 115 `eval-only` rows re-reviewed, moving those this slice can pin and leaving the rest, so that only judgement stays with evals.
41. As a reader, I want the feature map to carry the guard, `--help` and `--all`, so that it still says how to use each command.

### Rollout

42. As the operator, I want the comment sweep done first, so that the repo can go public early if the free Actions minutes run short.
43. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger and mutations, so that it meets its own standard.

## Implementation Decisions

- **No requirement and no ADR.** This is tooling for building the repo. The closest candidates are using `comment-sicko` unsoftened and needing `--all`. Both are surprising and real trade-offs, but neither is hard to reverse: one is a rule in `AGENTS.md` and git keeps the deleted comments, and the other is a flag. Each is recorded in `AGENTS.md` instead, as the ADR rules say.

### Comments

- **The judge is pstack's `comment-sicko` as it ships**, from the operator's environment. Don't copy it into the repo, and don't add exceptions to its brief. Nothing in `check` or CI may need it.
- **Spawn the agent directly.** pstack's `no-comments` skill, which normally spawns it and checks its report, can be started only by a person. The spawning agent does the checking, as story 7 says. The sweep tickets work the same way, before the rule itself lands.
- **No public API contract.** Nobody outside the repo imports this code. What outsiders rely on is the commands' usage text and the JSON Schemas, whose descriptions are code. So doc comments are judged like any other comment.
- **Comments that give a reason for our own choices go.** Git history keeps them. A ticket proposes an ADR for a reason that passes the three tests. A reason forced by an outside tool, such as how Claude Code reads a hook's exit code, stays under `comment-sicko`'s own exception, with proof.
- **The two `biome-ignore` comments stay**, under the same exception: JSON Schema requires the `then` keyword. Other `biome-ignore` comments are left to `comment-sicko`, not the suppression test.
- **Scope** is TypeScript in `src/`, `scripts/` and `tests/`. Comments in workflows, shell scripts and configuration files stay.
- **Sweep tickets**: one per folder in `src/` (ten today), one for `scripts/`, and a few for `tests/`.
- **Reshaping `src/` falls under the existing rules.** Run `mutate` on it as `AGENTS.md` says. When it changes the plugin's bundle, rebuild and raise `version`. Deleting comments alone doesn't change the bundle, which is minified.
- **The `pr` skill doesn't change.** The diff shows the deletions, and the agent's final message covers the rest.

### Suppression test

- It matches comments only, so a test's own strings may contain the words. There are no such comments today.
- It is the enforcer for its row in the conventions table. The sentence "Never add a comment that suppresses one" then goes from `AGENTS.md`.

### Guard hook

- It is `check hook generated`, beside `check hook push`, and refuses in the same way: JSON `permissionDecision: "deny"` with exit 0. Like the push guard, it must work before `npm ci`.
- The repo's settings need one handler for `Edit` and one for `Write` for each folder, because an `Edit(...)` rule doesn't match the Write tool. The command also checks the path itself.
- `check:generated` stays the enforcer. The guard only warns earlier, and the "Don't edit them" sentence in `AGENTS.md` goes.
- It is an entry point of the "Keep the repo green" feature.

### Commands

- `--help` is an option, not an entry point. The feature map's test finds subcommands by reading each command's code, so it must not count `--help` as one.
- `npm run check` still runs everything when given no arguments, because that is its normal use.
- This changes stories 6, 26, 27 and 28 of [Verify the tests](https://github.com/rehbeinjarrod/scorpion/issues/212): running on everything now needs `--all`. That landed spec stays as it is, and its ledger is updated.
- npm scripts with no usage text, such as `lint` and `typecheck`, rely on their configuration and failure messages.

### Conventions table

- This changes story 25 of [Conventions as lint rules](https://github.com/rehbeinjarrod/scorpion/issues/192), which asks for every rule, each with its enforcer or "judgement". The table's introduction, its test and the sentence in `AGENTS.md` that links it change together.
- An enforced rule also appears in prose only where story 26 keeps it.

### Ledger rows

When a sentence goes, its row changes in the same PR:

| What still holds the story | The row |
|---|---|
| An enforcer | Becomes `enforcer`, with that enforcer's tests and mutations |
| Another copy of the sentence | Pins that copy |
| Nothing | The sentence stays |

This needs no new class and no schema change. The known moves:

| Ledger | Row | Change |
|---|---|---|
| Bind | 26a, 26b | Merge into one `enforcer` row, held by the push guard |
| Verify the tests | 22a | Loses its suppression sentence |
| Verify the tests | 22b | Splits: adding no suppression comment becomes `enforcer`, and answering each survivor well stays `eval-only` |
| Verify the tests | 6, 26a, 27, 28 | Name `--all` |
| Verify the tests | 64 | Checked against the enforced-only table |
| Conventions as lint rules | 25 | Rewritten for the enforced-only table |
| Conventions as lint rules | 26 to 29 | Checked against it, and 29 follows story 37 |

The rows for the comment sweep are `done`, with its PRs as evidence.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or committed text and configuration read in place.
- Two seams, both existing and agreed with the operator:
  - **Seam 1: each command's entry function**, called with arguments and input.
    - **Guard hook** (`runCheck` with `hook generated`): refuses `Edit` and `Write` in both folders, by absolute and relative path; lets every other file through, and input it can't read; the reason names the source and `npm run build`. A few tests also run the exact command from the repo's settings, because only that shows the guard working in a checkout with no `node_modules`, and letting the edit through when it crashes. Prior art: `check-push-hook.test.ts`.
    - **`--help`** (all seven entry functions): alone and after a subcommand, it prints the usage, exits 0 and does nothing else. Prior art: the usage tests in `check.test.ts`, `docs-check.test.ts` and `history-check.test.ts`.
    - **`--all`** (`runMutate`, and `runSpecs` with `pinned`): no scope is a usage error and makes no clone; `--all` covers everything; `--all` with a narrower scope is a usage error. The existing tests that run either command on everything pass `--all` instead of nothing. Add no real StrykerJS run, because `npm test` runs in the `Stop` hook, which has a 120-second limit. Prior art: `mutate.test.ts`, `specs-pinned.test.ts`.
  - **Seam 2: committed files read in place.** No suppression comments in the code; the conventions table; the rules in the `AGENTS.md` files; the weekly workflow; the feature map; the guard's four handlers in the repo's settings, and none in the plugin. Prior art: `temp-folder.test.ts`, `conventions.test.ts`, `committed-docs.test.ts`, `weekly-workflow.test.ts`, `feature-map.test.ts`, `check-push-hook.test.ts`.
    - The suppression check also runs on altered input: each of the four comments fails, in line and block form, and the same words in a string pass.
    - The conventions check also fails on a `judgement` row, in place of the cases that allow one.
- The comment and prose sweeps get no tests of their own. They are one-off work, with their PRs as evidence. The existing tests hold the code they reshape, a test or type holds behaviour only a comment stated, and `specs check` reports a ledger mutation whose text a deletion removed.

## Out of Scope

- Going public, and required checks. That is its own spec, [Go public](https://github.com/rehbeinjarrod/scorpion/issues/321).
- Keeping within the free Actions allowance until then: [How does the repo stay within the free Actions allowance until it goes public?](https://github.com/rehbeinjarrod/scorpion/issues/266)
- Removing what skills repeat from the rules files, and testing whether the remaining prose earns its place: slice 6, once evals can show a skill getting worse.
- A check that code has no comments, or that a kept comment deserves its place. `comment-sicko` judges that.
- Comments outside `src/`, `scripts/` and `tests/`.
- Refusing hand edits made through shell commands. `check:generated` catches those.
- Eval cases for `eval-only` rows, including whether agents follow the comment rule: slice 6.

## Further Notes

- Rollout order:
  1. The comment sweep, with the suppression test alongside it.
  2. The `AGENTS.md` rule for comments in new code.
  3. The guard hook, then `--help` and `--all`. These don't depend on each other.
  4. The prose sweep: the root `AGENTS.md` with its commands table, the conventions table, then the other rules files, `docs/agents/` and the skills. It needs step 3, because the detail moves into usage text.
  5. The re-review of the `eval-only` rows, then spec review on this spec.
- **Actions minutes.** On 8 December, 528 free minutes were left until 1 January, enough for about 56 merged PRs at 9.4 minutes each (extrapolated). The first weekly run is due on 13 December at 17:23 UTC, and would take 163 to 254 of them if the repo is still private. Going public is its own spec, [Go public](https://github.com/rehbeinjarrod/scorpion/issues/321), and lands before then.
- The research behind it is pooled in the local wiki page `projects/shrink-prose.md`. Its findings, restated:
  - Executable checks raised rule compliance from 67.0% to 88.3% ([ContextCov](https://arxiv.org/pdf/2603.00822v2)), and agents follow stale instruction files over the code ([study](https://arxiv.org/pdf/2610.30571)).
  - Shorter isn't better in itself: two controlled tests found no effect of file length or rule count ([McMillan](https://arxiv.org/pdf/2605.10039), [Zhang et al.](https://arxiv.org/pdf/2604.11088v2)). No study found deletes a sentence once a check enforces it.
  - Model-written condensing lowered success on skills, and deleting sentences didn't ([study](https://arxiv.org/pdf/2607.03048v2)).
  - Agents almost never use a repo tool the instruction file doesn't name ([ETH](https://arxiv.org/pdf/2602.11988v3)), so every command keeps its line.
  - The evidence for pruning comments is weak and mixed. Wrong comments mostly hurt ([Macke and Doyle](https://arxiv.org/pdf/2404.03114)), and removing comments had small effects of either sign ([Jiang et al.](https://arxiv.org/pdf/2505.08120), [Hrubec and Cito](https://arxiv.org/pdf/2606.01326)). The operator decided to go ahead knowing this.
  - Reviewing a repair against the docstring cut wrong repairs from 12.2% to 0.3% on Opus 5.5, and an executable check of the same behaviour in CI helped four of the five agents tested ([Green CI, Swallowed Errors](https://arxiv.org/pdf/2612.02421v2)). That is why story 4 asks for a test or type.
- Not established, so the build finds out:
  - How much reshaping `comment-sicko` asks for, and so how many extra tickets the sweep needs.
  - How many sentences the prose sweep removes.



