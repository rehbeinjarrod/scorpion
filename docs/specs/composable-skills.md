---
type: spec
status: built
date: 2026-12-19
issue: "https://github.com/rehbeinjarrod/scorpion/issues/480"
requirements:
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
  - ../requirements/0049-each-rule-an-agent-applies-is-stated-once-where-the-behaviour-that-applies-it-lives.md
tags: [spec, skills, evals, ledgers]
---

# Composable skills

Slice 6b of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 6b: write the composable-skills spec issue](https://github.com/rehbeinjarrod/scorpion/issues/471), from the decisions in [Slice 6b: what the composable-skill standard adds](https://github.com/rehbeinjarrod/scorpion/issues/469) and the notes in [Slice 6b: pool and promote the composable-skills research](https://github.com/rehbeinjarrod/scorpion/issues/470), refined by its grilling.

It slices these requirements:

- [REQ-0011: Every story's pinning is recorded and proven mechanically](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md), its criterion that a touched spec's record is reviewed again and stays pinned.
- [REQ-0023: Agent judgement is evaluated, and a case reruns only when its inputs change](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md), its criterion that a case's recorded inputs are exactly the files that can change its run.
- [REQ-0049: Each rule an agent applies is stated once, where the behaviour that applies it lives](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0049-each-rule-an-agent-applies-is-stated-once-where-the-behaviour-that-applies-it-lives.md).

It builds [ADR 0005: Each skill owns its rules, and shared rules live in core skills](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/architecture/decisions/0005-each-skill-owns-its-rules-and-shared-rules-live-in-core-skills.md), proposed, which the closure PR accepts.

## Problem Statement

The repo's skills share their rules through the rules files, and their eval cases pay for it:

- **A case isn't atomic.** Every case hashes all of `src/`, `scripts/`, the rules files and the copied templates. An edit to any of them makes every case stale, so a one-line change to one skill's rule reruns every case in the repo.
- **A rule lives in two places, or in the wrong one.** All six wiki skills begin by reading `docs/research/AGENTS.md`, and `spec-review` classifies stories by the rule in `docs/specs/AGENTS.md`. What a skill does depends on a file outside it, which the skill's own cases don't own.
- **A shared rule has no home of its own.** The no-wiki stop, operator-only answers and Edit/Write-only changes are applied by all six wiki skills, and stated in a rules file every wiki session reads, whether it needs them or not.
- **A calling skill can't be tested on its call alone.** Nothing grades whether a skill reaches for another one, apart from running both in full.
- **Ledgers stand still while the build moves.** When a change lets a lower layer of the pyramid hold a story, or moves what pins one, the landed spec's ledger isn't revisited unless someone remembers. Spec review stops on a closed spec.
- **A superseded row doesn't say which story took over.** `supersededBy` holds only the superseding spec's issue URL, and nothing checks that it names a real story.

## Solution

The composable-skill standard, built on the repo's own skills:

1. **Atomic cases.** A case hashes, and its workspace holds, only what can change its run: the pins, its own folder, its skill's folder, the core skills it calls, the inputs it declares, and the CLIs' imported files. **What is hashed is what is copied.** `npm run evals -- rehash` moves fresh cases to a new hash function without a run.
2. **The standard, held by `evals check`.** Each skill owns the rules only it applies, in its own folder. A rule two or more skills apply lives in a **core skill**. `evals check` refuses a repo skill that names a rules file, a core that blocks model invocation, and a routing case that doesn't declare its core.
3. **Routing cases with stub cores.** The eval-plugin generator gives a routing case a stub of each core it declares, so the case grades only the call.
4. **The guard-core pilot.** The first core, called by all six wiki skills, measures whether the hop fires.
5. **The migration.** The wiki skills, `spec-review` and `pr`/`clean-up` move to the standard, one PR each, with before-and-after runs for those that have cases.
6. **Ledgers follow the build.** `npm run specs -- touched --base <ref>` lists the landed ledgers a diff touches, and a new core, `review-ledger`, re-reviews them. `supersededBy` names the superseding story, and `specs check` checks it exists.

| Part | In `check`? | Where it runs |
|---|---|---|
| New hash, `evals check` rules | Yes, inside `evals check` | Wherever `check` runs |
| `evals rehash` | No | By hand, on a PR that changes the hash function. Never in CI |
| `evals run --runs <n> --no-record` | No | The manual eval job, or locally once sandboxed Bash works |
| `specs touched` | No | At the end of an implement, by an `AGENTS.md` rule |
| `supersededBy` successor check | Yes, inside `specs check` | Wherever `check` runs |
| Pilot and before-and-after runs | No | One-off, recorded on their PR |

## User Stories

### Atomic cases

1. As the operator, I want a case's hash to cover only the pins, its own folder, its skill's folder, the folders of the core skills it declares, the `inputs:` it declares, and the tool closure, so that a change reruns only the cases it can affect.
2. As the operator, I want the tool closure computed from esbuild's list of input files for `scripts/wiki.ts` and `scripts/specs.ts`, not declared by hand, so that a CLI change reruns the cases that use it and no list goes out of date.
3. As the operator, I want a case to declare other skills, templates, the fixture wiki and the hooks under `inputs:`, so that what it reads beyond its skill is named in one place.
4. As the operator, I want the scaffold to lay exactly the hashed set in the workspace, so that an input a case doesn't declare isn't there to affect its run.
5. As the operator, I want the rules files, all of `src/` and `scripts/`, and the hooks to leave the default set, so that editing a rules file makes no case stale and can't change a case's run.
6. As the operator, I want the production `node_modules` the CLIs need still copied and hashed through the lockfile, so that `npm run wiki` and `npm run specs` work in the workspace as today.
7. As the operator, I want a trigger case to keep hashing every skill's description, so that a new or reworded description reruns the cases that measure triggering.
8. As the operator, I want `npm run evals -- rehash` to move every case that was fresh under the old hash function to its new hash, so that a change to the hash boundary starts no paid run.
9. As the operator, I want `rehash` to refuse, naming the stale cases, while any case is stale under the old hash function, so that a stale result is never carried across as fresh.
10. As the operator, I want `rehash` to follow the repo's command conventions (`--help`, exit 2 on bad usage) and never run in CI, so that it is a deliberate, local act.
11. As the operator, I want editing one core's rule to make only that core's own cases, and the cases that run it in full, stale, so that a shared rule's change reruns no more than it has to.

### The standard

12. As a maintainer, I want each skill to hold the rules only it applies in its own folder, in `SKILL.md` or `references/`, so that a skill and its cases own its behaviour.
13. As a maintainer, I want a rule that two or more skills apply moved into a core skill, so that it is stated once (REQ-0049).
14. As a maintainer, I want the rules files to keep only what binds sessions with no skill loaded, plus what lint, the hooks and Obsidian read, so that they are a lever left for users to tailor, not where the repo's own behaviour lives.
15. As a maintainer, I want a skill to count as a core when another skill's body tells it to call that skill, with no front-matter field, so that nothing has to be kept in step by hand.
16. As a maintainer, I want every core to set `user-invocable: false` and stay model-invocable, so that orchestrators can call it and the operator doesn't see it in the menu.
17. As the operator, I want `evals check` to fail when a repo skill's files name `AGENTS.md` or `CLAUDE.md`, so that a skill can't quietly depend on a rules file again.
18. As the operator, I want `evals check` to fail when a core skill sets `disable-model-invocation: true`, so that no orchestrator's call is blocked.
19. As the operator, I want `evals check` to fail when a routing case doesn't declare the core it grades, so that its stub is generated and its hash covers the core's front matter.
20. As an agent starting a session, I want the session-start hook to name the wiki skills rather than send me to `docs/research/AGENTS.md`, so that I reach for the skill that holds the rules.
21. As the operator, I want only the cases that declare the hook (the trigger cases) to hash it, so that a change to the hook's text reruns only them.

### Routing cases and stub cores

22. As the operator, I want the eval-plugin generator to give each routing case a stub of each core it declares, with the core's real name and description and a body saying "Reply `core called` and stop", so that the case grades only whether the orchestrator called the core.
23. As the operator, I want a routing case to hash only its core's front matter, so that changing the core's body reruns the core's own cases and not every routing case.
24. As the operator, I want a routing case graded by `tool_used` on `Skill` with the core's name, so that the call is graded deterministically.

### The guard-core pilot

25. As a maintainer, I want a guard core holding the no-wiki stop, operator-only answers and Edit/Write-only changes, called by all six wiki skills, so that the wiki's shared rules live once.
26. As the operator, I want a routing case for each of the six wiki skills calling the guard core, so that each call is graded.
27. As the operator, I want the pilot to run each routing case 10 times with the real core, on the pinned model, with its `Skill` grader scored, before stub cores exist, so that the hop rate is measured on the real thing.
28. As the operator, I want a hop rate below 0.9 to make orchestrators read the core's `SKILL.md` instead of calling it, with ADR 0005 amended to say so while it is proposed, so that a call that doesn't fire reliably isn't relied on.
29. As the operator, I want the pilot to settle whether orchestrator bodies write the core's bare or namespaced name, so that every later call uses the form that fires.
30. As the operator, I want the pilot's runs and hop rate recorded on its PR, so that the evidence for the 0.9 decision is kept.

### Repeated runs

31. As the operator, I want `npm run evals -- run --runs <n> --no-record` to run each chosen case n times, print each run's score and each case's mean, and leave the ledger untouched, so that measurements don't move the ledger.
32. As the operator, I want `--no-record` required with `--runs` above 1, so that a repeated run never records by accident.
33. As the operator, I want the manual eval job to take `runs` as an input and pass `--no-record` with it, so that the pilot and before-and-after runs can be made in Actions.

### The migration

34. As a maintainer, I want the migration done one PR per step, in this order, each with `evals rehash` where it changes the hash, so that each step is reviewable and revertible:
    1. the remaining wiki skills move their own rules into their folders;
    2. `spec-review` moves, adding `review-ledger`;
    3. `pr` and `clean-up` move their rules into their folders.
35. As the operator, I want each migrated skill with cases to have each case run 3 times before its change and 3 times after, on the same pins, so that a move that changes behaviour shows.
36. As the operator, I want a skill to pass when its mean after is no more than 0.05 below its mean before and no case drops from 1 to below 0.5, so that the bar is fixed before the runs.
37. As the operator, I want the before-and-after runs recorded on the PR, not held by `check`, so that they are evidence, not a gate that reruns.
38. As the operator, I want `pr` and `clean-up` moved with no cases and no runs, so that their cases stay with the spec for the remaining eval-only rows.
39. As a maintainer, I want each migration PR to list, for each rules file it touches, what it moved out and what it kept with the reason, so that the rules-file test is applied visibly.
40. As a maintainer, I want the migration to decide whether `spec-review`'s open-spec path calls `review-ledger` instead of keeping its own coverage brief, favouring one copy, so that the ledger review is stated once if it can be.

### Ledgers follow the build

41. As the operator, I want a landed ledger's rows rewritten, class changes included, wherever the build lets a lower layer of the pyramid hold a story, each change explained on its PR, so that specs stay pinned rather than keeping their old pin.
42. As an agent, I want `npm run specs -- touched --base <ref>` to list each landed ledger that the diff from the merge base changes, or one of whose rows names a test file or mutation file the diff changes, so that I know which ledgers to re-review.
43. As an agent, I want `specs touched` to be deterministic, have `--help`, and not run in `check`, so that it is cheap and predictable.
44. As an agent, I want a `review-ledger` core skill that takes a landed spec and a base ref, reads the landed spec, its ledger at the base and the diff from the base to `HEAD`, and returns row changes, each with its reason and any class change, so that a ledger is re-reviewed by one rule.
45. As an agent, I want `review-ledger` to run `specs check` and `specs pinned` on the ledger it changed, so that it hands back a ledger that holds.
46. As the operator, I want a row `review-ledger` leaves unpinned opened as a `ready-for-agent` issue that links the spec, so that a gap goes through the normal issue flow.
47. As the operator, I want `review-ledger` to skip a row with `supersededBy`, so that a superseded story isn't re-pinned.
48. As the operator, I want `spec-review` to call `review-ledger` for a closed spec, in place of today's stop, so that I can re-review a landed ledger by hand.
49. As the operator, I want an `AGENTS.md` rule saying that, after acting on the code review, an agent runs `specs touched --base origin/main` and, for each ledger it lists, spawns a fresh agent, not a fork, that calls `review-ledger`, with its result committed, so that the implement's context doesn't shape the judgement.
50. As the operator, I want each migration PR to run `review-ledger` on the ledgers its move touches (the research-wiki spec, Eval layer, Shrink prose, PR and clean-up, and the spec lifecycle), with the PR's merge base as the base, so that the migration carries the repo along.
51. As the operator, I want `review-ledger` cases: one where the diff changes a row's class, one where it changes nothing, and a routing case from `spec-review`'s closed-spec path, so that its judgement and its call are graded.

### Superseded rows

52. As the operator, I want `supersededBy` to hold the superseding spec's issue URL, its story and, for a split story, its part, so that a superseded row names exactly what took over.
53. As the operator, I want `specs check` to fail when `supersededBy` names a spec with no landed ledger, or a story or part that ledger has no row for, so that a successor can't be mistyped.
54. As the operator, I want the one existing superseded row, the spec lifecycle's story 15, migrated to the new form, naming the story of [Backfill requirements from the landed specs](https://github.com/rehbeinjarrod/scorpion/issues/418) that took over, so that every ledger matches the schema.
55. As a maintainer, I want `docs/specs/AGENTS.md` to say what `supersededBy` holds in its new form, so that spec review writes it right.
60. As the operator, I want a spec to list each story it supersedes in an earlier landed spec under an optional `## Supersedes` heading after `User Stories`, one bullet per story, `- [<spec title>](<issue URL>) story 10[, part a]: by story 3[, part b]`, with the heading in the spec template, so that replacing a story is part of the authority the spec grants.
61. As the operator, I want `specs check` to fail when a landed spec's `Supersedes` line names a spec with no landed ledger, a story or part that ledger has no row for, a "by" story or part that isn't the spec's own, or a row whose `supersededBy` doesn't name it back, so that closure can't land a successor without marking what it replaced.
62. As the operator, I want `specs check` to fail when a `supersededBy` names a landed spec whose `Supersedes` section doesn't list that row, so that a successor can't be claimed outside the spec that granted it.
63. As the operator, I want `history check` to let a landed spec add a `Supersedes` section, or lines to one, only when each new line matches a `supersededBy` already on the base, so that a landed spec can record a link already made but never claim a new one.
64. As the operator, I want the landed specs of [#505](https://github.com/rehbeinjarrod/scorpion/issues/505) and [#418](https://github.com/rehbeinjarrod/scorpion/issues/418) given `Supersedes` lines for Eval layer story 10 and the spec lifecycle's story 15, in the PR that adds stories 61–63, so that every existing superseded row passes the two-sided check.
65. As the operator, I want `specs closure`, on a `close-spec-` branch, to fail on any change to a landed spec, and on any change to another landed ledger except a row gaining `supersededBy` and dropping its tests, `mutation` and `evalCase`, so that a closure PR lands its successor and marks what it replaced in one commit, and does nothing else outside its own spec.
66. As a maintainer, I want closure's scope stated once, in `spec-review`'s closure step, with `docs/specs/AGENTS.md` saying only that `specs closure` enforces it in CI and pointing to the skill, so that the rule has one home.

### Carrying the repo along

56. As a reader, I want the feature map to carry `evals rehash`, `evals run --runs` and `specs touched`, and the new core skills, so that it says how to use them.
57. As a reader, I want the glossary's **Core skill**, **Orchestrator skill** and **Routing case** to match what is built, so that the terms mean one thing.
58. As the operator, I want ADR 0005 accepted in this spec's closure PR, amended first if the pilot changes it, so that the decision is recorded as built.
59. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger and mutations, and an eval case for each of its `eval-only` stories, so that it meets its own standard.

## Implementation Decisions

### Hash and workspace

- One list drives both the hash and the scaffold. Today they share the fixed workspace file list, which holds every rules file, `src/`, `scripts/` and the templates. That list goes. Each case's set is built from its own declarations plus the tool closure and the pins.
- The tool closure is computed from esbuild's metafile for the two CLI entry scripts. It is the same for every case, because both CLIs are always laid in. The production `node_modules` stay hashed through the lockfile, as today.
- `inputs:` holds repo paths, files or folders. It goes in the case file. If `claude plugin eval` rejects an unknown key there, it goes in the `prompt.md` front matter, where tags may already sit. The build checks which, and the case reader supports one place only.
- Cores are declared as skill names, and found under `.claude/skills/`. A routing case's declared core contributes only its front matter to the hash. Any other case's declared core contributes its whole folder.
- The hook is an input like any other. Only a case that declares it gets it in the eval plugin and in its hash.
- `rehash` computes each case's hash under the old function and the new one. It needs the old function, so the change that alters the hash keeps the old function until its PR has run `rehash`, then deletes it. It records nothing else and runs no case.

### The standard and `evals check`

- A "repo skill" is a folder under `.claude/skills/`. The rules-file check scans every file in it for `AGENTS.md` or `CLAUDE.md`, as a name or a path.
- A core is found by scanning other skills' bodies for an instruction to call it by name. The scan reads only skill folders, not cases.
- A routing case is a case carrying a `routing` tag, in the way `trigger` marks a trigger case.
- The new failures are findings of `evals check`, so they join `check` with no new step.

### Repeated runs

- `--runs <n>` reuses `claude plugin eval`'s own repeat setting where it has one, and otherwise runs the case n times. The canary still runs first, once.
- `--no-record` is also how the pilot runs. Slice 7's `pass-k` cases can reuse `--runs` later.

### Migration

- The pilot comes before stub cores in the build order, so its routing cases run the real core with no extra flag.
- Each skill's cases are re-scoped to the new hash in the same PR that moves its rules, with `rehash` for those whose result still stands.
- A wording test that pins a sentence in a rules file follows its ledger row: `review-ledger` rewrites it to pin the sentence's new home, or reclasses the row to `eval-only` with a case.

### `review-ledger` and `specs touched`

- `review-ledger` is a core: model-invocable, `user-invocable: false`. `spec-review` calls it on a closed spec, and the fresh agent from the `AGENTS.md` rule calls it after an implement.
- No CI check enforces the `AGENTS.md` rule, because "reviewed, no change" can't be told apart from "not reviewed".
- `specs touched` uses the merge base with `--base`, like `specs closure` and `mutate`. It exits 0 whether or not it lists anything, and 2 on bad usage or when git can't find the base.

### `supersededBy`

The ledger row's field changes from a URL to an object:

```ts
supersededBy?: { issue: string /* GitHub issue URL */; story: number; part?: string }
```

Its JSON Schema is regenerated. A superseded row still names no tests and has null `mutation` and `evalCase`. The successor check finds the superseding spec's landed file by its `issue` front matter, and the ledger beside it.

### `Supersedes`

- Replacing a story in a landed spec is the spec's authority, not the review's judgement, so the spec declares it, and closure copies it onto the old rows. Closure writes `supersededBy` because before closure the successor has no landed ledger for the successor check to find.
- `specs check` reads the section by its heading, as it reads `User Stories`, and checks both sides: each line has a matching `supersededBy`, and each `supersededBy` has a matching line.
- `history check` gains a landed-spec edit beside the `requirements` list: the `Supersedes` section may grow, only with lines that match a `supersededBy` already on the base.
- The two-sided check, the `history` edit and the backfill of #505's and #418's landed specs land in one PR, since the check fails on `main` without the backfill.
- `specs closure` compares each other landed ledger at the merge base with `HEAD`, row by row. The allowance is built so that another, such as one for requirement ledgers ([#476](https://github.com/rehbeinjarrod/scorpion/issues/476)), can sit beside it.
- Between a successor's tickets and its closure, the old row stays pinned by `review-ledger` as today; it names its successor only from closure on.

### Ledger rows

| Ledger | Rows | Change |
|---|---|---|
| Spec lifecycle (#32) | 15 | `supersededBy` migrated to the object form |
| Research wiki, Eval layer, Shrink prose, PR and clean-up, Spec lifecycle | Those that a migration PR touches | Re-reviewed by `review-ledger` on that PR, each change explained there |

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files. Skill behaviour is tested only through eval cases. No new test pins a skill's wording.
- Seams, agreed with the operator, each an existing entry function. No new harness is needed:
  - **`runEvals`**, against a temporary repo:
    - `check`: the new hash set, the three new failures, and stale listing. Prior art: the "evals check" group in `tests/evals.test.ts`.
    - Staleness under the new hash: one core's rule edit makes only that core's cases stale; a rules-file edit makes none stale; a declared input does. These rewrite the "evals stale" group's tests in `tests/evals.test.ts`.
    - `rehash`: it moves fresh cases, refuses while any case is stale, and prints `--help`. It sits beside "evals stale".
    - `scaffold`: the copied set equals the hashed set, and routing cases get stub cores. Prior art: "evals scaffold" and "the eval plugin" in `tests/evals.test.ts`.
    - `run --runs <n> --no-record`: per-run scores and the mean, and an untouched ledger, driven by the fake `claude`. Prior art: "evals run" in `tests/evals.test.ts`.
  - **`runWiki` with `hook`**: the SessionStart text names the wiki skills and doesn't point sessions to the rules file. Prior art: "wiki hook summary" in `tests/wiki-hook.test.ts`.
  - **`runSpecs`**:
    - `touched --base`, against a temporary git repo: a changed ledger, a row's changed test file, a row's changed mutation file, the merge base, bad usage and a missing base. Prior art: `tests/specs-closure.test.ts` and `tests/helpers/git.ts`.
    - `check` with the object `supersededBy`: a good successor, a spec with no landed ledger, and a missing story or part. Prior art: `tests/specs-check.test.ts`.
    - `check` with a `Supersedes` section: a matching pair, a line with no `supersededBy`, a `supersededBy` with no line, a "by" story the spec lacks, and a spec with no section. Prior art: `tests/specs-check.test.ts`.
    - `closure --base`: a row gaining `supersededBy`, a row changing anything else, a changed landed spec, and a new spec with its ledger. Prior art: `tests/specs-closure.test.ts`.
  - **`runHistory`**, against a temporary git repo: a landed spec adding a `Supersedes` line that matches a `supersededBy` on the base, and one that matches none. Prior art: `tests/history-check.test.ts`.
  - **Eval cases**: the guard core's own cases, `review-ledger`'s two cases, and the routing cases. `tests/eval-coverage.test.ts` holds their tags against the ledger.
- The existing wording tests (`spec-review-skill`, `wiki-*-skill`, `pr-skill`, `clean-up-skill`) follow their ledger rows as `review-ledger` rewrites them.
- The pilot, the before-and-after runs, the migration of story 15's row and the `Supersedes` backfill are one-off events (`done` rows), with their PRs as evidence.

## Out of Scope

- Cases for `pr` and `clean-up`: the spec for the remaining eval-only rows.
- Slice 7's `classify-stories` core, its `pass-k` cases, and the pilot of a call made from inside a subagent. This spec's pilot covers calls from the main session only.
- Setting the eval budget, and running evals in `check`.
- Fixing sandboxed Bash on the operator's machine.
- A CI check that ledgers were re-reviewed.
- Closure writing requirement ledgers: [#476](https://github.com/rehbeinjarrod/scorpion/issues/476).
- The shipped plugin's skills under `plugin/`.

## Further Notes

- Build order:
  1. The hash boundary, "hashed equals copied", `inputs:`, and `evals rehash`.
  2. `evals run --runs <n> --no-record`, and the job input.
  3. The guard core and the pilot, with real cores.
  4. The `evals check` rules and stub cores.
  5. The session-start hook.
  6. The migration PRs: the wiki skills, then `spec-review` with `review-ledger`, then `pr`/`clean-up`.
  7. `specs touched`, the `AGENTS.md` fresh-agent rule, and `supersededBy`'s object form with its successor check.
- Slice 7 fits unchanged: `classify-stories` is a core, the `pass-k` cases declare their spec fixture and the core's folder, and slice 7 is the first new user of `supersededBy`, for #32 story 35.
- The 0.9 hop-rate bar, "hashed equals copied" and the before-and-after thresholds live here, not in ADR 0005: each fails "hard to reverse".


