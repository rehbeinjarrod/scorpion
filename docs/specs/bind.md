---
type: spec
status: built
date: 2026-12-05
issue: "https://github.com/rehbeinjarrod/scorpion/issues/137"
requirements:
  - ../requirements/0010-a-spec-and-its-decisions-are-accepted-together-in-one-operator-approved-change.md
  - ../requirements/0014-red-work-cannot-move-on.md
  - ../requirements/0020-checks-are-fast-enough-for-where-they-bind.md
  - ../requirements/0030-each-domain-term-has-one-meaning-everywhere.md
  - ../requirements/0031-commands-are-machine-readable.md
  - ../requirements/0033-hooks-follow-the-hook-protocol-and-are-never-the-sole-enforcer.md
tags: [spec, binding-check, git-hooks, ci]
---

# Bind

Slice 1 of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 1: write the bind spec issue](https://github.com/rehbeinjarrod/scorpion/issues/78), from the decisions in [Slice 1: what npm run check runs, and where it binds before required checks exist](https://github.com/rehbeinjarrod/scorpion/issues/76), refined by its grilling.

## Problem Statement

The repo's checks are strong but advisory. CI runs types, lint, tests and the generated-files check on Node 22.18 and 24, but nothing stops work on a red result:

- **The merge doesn't wait.** This private repo can't have required status checks or branch protection (both return HTTP 403 without a paid plan), so a red PR can be merged.
- **The agent's turn doesn't wait.** Nothing runs the checks inside a Claude Code session. An agent can finish its turn on a broken tree and hand it on.
- **The push doesn't wait.** No git hooks are installed, so red commits leave the machine.
- **The checks aren't one thing.** CI lists its steps one by one, and `specs check` from the Story ledger spec runs only inside `npm test`'s self-test, not as its own step. There is no single command a hook, a push and CI can all run.
- **Two story-ledger enforcers are waiting on this slice.** `#32` stories 14b and 42b, a closure PR touching only `docs/specs/` and ADRs, were waived here, and Story ledger's 37b, 38b and 39b rely on `specs check` actually running.

## Solution

One `npm run check` runs every check and reports every failure. It **binds** in three places, so a red result stops work from moving on:

- **The agent's turn**: a repo-only Claude Code `Stop` hook blocks the agent from ending its turn while the tree is dirty or unpushed and `check` is red.
- **The push**: a committed `.githooks/pre-push`, installed by npm's `prepare`, aborts a push while `check` is red.
- **The merge**: CI runs `check`; a written rule in `AGENTS.md` says to merge only when CI is green on the PR's head commit, until going public brings real required checks.

CI also gains a closure check: on a `close-spec-*` branch, it fails when the PR changes any file outside `docs/specs/` and `docs/architecture/decisions/`.

The repo is carried along: whatever `check` turns up is fixed, and story-ledger rows this slice can now pin move from `eval-only` to `enforcer`. The glossary gains **Binding check**.

## User Stories

### One check

1. As the operator, I want one `npm run check` that runs typecheck, lint, test, `check:generated` and `specs check`, so that every place that binds runs the same thing.
2. As the operator, I want `check` to run every step even after one fails, and report each failed step, so that one run shows everything to fix.
3. As the operator, I want `check` to exit 1 when any step failed and 0 when all passed, so that hooks and CI can act on it.
4. As the operator, I want `check` to print a summary naming each step and whether it passed, so that a failure is found without reading every step's output.
5. As the operator, I want `check` to leave out wiki lint, because the research wiki is local-only and missing in CI and other clones, so that `check` gives the same answer everywhere.
6. As the operator, I want `check` to leave out `build`, because build rewrites committed files and `check:generated` already proves them fresh, so that running `check` never changes the tree.

### The agent's turn

7. As the operator, I want a `Stop` hook in the repo's `.claude/settings.json` that runs `check`, so that an agent can't end its turn red.
8. As the operator, I want the hook only in the repo's settings, not the shipped plugin, so that plugin users, who have no `npm run check`, are never blocked.
9. As the operator, I want the hook to do nothing when the tree is clean and the branch is not ahead of its upstream, so that read-only turns and turns after a push stay fast.
10. As the operator, I want the hook to run `check` when the tree has uncommitted or untracked changes, so that unfinished work is checked.
11. As the operator, I want the hook to run `check` when the branch is ahead of its upstream, or, with no upstream, ahead of `origin/main`, so that unpushed commits are checked.
12. As the operator, I want the hook to block a red result by printing JSON `decision: "block"` with a `reason` and exiting 0, so that the block holds regardless of how stderr looks.
13. As an agent, I want the block's reason to name each failed step and the tail of its output, capped at about 4 KB, so that I can fix it without running `check` again.
14. As the operator, I want the hook to block every red result and ignore `stop_hook_active`, so that the agent keeps working while it can, and Claude Code's own cap on consecutive blocks ends a stuck turn.
15. As an agent, I want the hook, when `node_modules` is missing, to block with a short reason telling me to run `npm ci`, so that a fresh worktree gives one clear instruction instead of five failures.
16. As the operator, I want no variable or flag that skips the hook, so that an agent can't turn it off itself.
17. As the operator, I want the hook on `Stop` only, not `SubagentStop`, so that subagents sharing the tree aren't trapped and `check` runs once per turn.

### The push

18. As the operator, I want a committed `.githooks/pre-push` that runs `npm run check` and aborts the push when it fails, so that red commits don't leave the machine.
19. As the operator, I want the hook to be a POSIX `sh` script committed as executable, so that git runs it on any machine.
20. As the operator, I want a `prepare` script that sets `core.hooksPath` to `.githooks`, so that `npm install` and `npm ci` install the hook with no extra step.
21. As the operator, I want `prepare` to do nothing outside a git checkout, so that installing from a tarball or a non-git copy doesn't fail.

### The merge

22. As the operator, I want CI to run `npm ci`, then `npm run check`, then `npm run build`, on Node 22.18 and 24, so that CI runs exactly what the hooks run, plus a build.
23. As the operator, I want CI on a PR from a `close-spec-*` branch to run `npm run specs -- closure --base origin/main`, so that a closure PR can only land the spec, its ledger and ADRs.
24. As the operator, I want `specs closure` to report each changed file outside `docs/specs/` and `docs/architecture/decisions/` as a JSON finding and exit 1 when there are any, so that a closure touching a requirement, the research wiki or code fails CI.
25. As an agent, I want a rule in the Code section of `AGENTS.md` to merge a PR only when CI is green on its head commit, so that the merge binds before required checks exist.
26. As an agent, I want the same rule to forbid `git push --no-verify`, so that the push hook isn't skipped.
27. As the operator, I want the rule to name going public with required checks as the step that retires it, so that the stopgap isn't kept by accident.

### Carry the repo along

28. As the operator, I want whatever `check` turns up on `main` fixed in this slice, so that `check` starts green.
29. As the operator, I want `#32`'s ledger rows 14b and 42b moved to `enforcer`, pinned by the `specs closure` tests and the CI step's pin, so that the slice-0 waiver is paid.
30. As the operator, I want Story ledger's rows 37b, 38b and 39b moved from `eval-only` to `enforcer`, pinned by the existing `specs check` tests plus a test that the `Stop` hook, `pre-push` and CI each run `check` and that `check` runs `specs check`, so that a ledger the check rejects can't reach `main`.
31. As the operator, I want all three landed ledgers re-reviewed, with every other `eval-only` row left as it is and `#32` 8 still waived to slice 5, so that only rows this slice can pin move.

### Glossary

32. As an agent, I want CONTEXT.md to define **Binding check**, a check whose failure stops work from moving on (an agent's turn ending, a push, or a merge), with a check that only reports called advisory, so that specs and reviews say "binds" with one meaning.

### Rollout

33. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger, so that its stories are classified like every other spec's.

## Implementation Decisions

- **Glossary.** Add to CONTEXT.md, under Building the product:
  - **Binding check**: a check whose failure stops work from moving on: an agent's turn ending, a push, or a merge. A check that only reports is advisory, not binding. _Avoid_: gate, guard, required check (a required check is one way to bind, at merge).
- **Check library.** A new `src/check/` library with an entry function `runCheck`, and a thin `scripts/check.ts`, in the wiki's pattern. `package.json` gets `"check": "node scripts/check.ts"`. Subcommands:
  - `check` (the default): runs the five steps in order as child processes, each with its output captured, never stopping early; prints each step's output, then a summary line per step; exits 1 when any failed.
  - `hook stop`: the `Stop` hook. Reads git state from the working folder:
    - clean (`git status --porcelain` empty) and not ahead (upstream, else `origin/main`) → prints nothing, exits 0;
    - `node_modules` missing → prints a block telling the agent to run `npm ci`;
    - otherwise runs the same steps; red → prints `{"decision":"block","reason":…}`, the reason naming each failed step and the tail of its output, capped at about 4 KB; green → prints nothing. Always exits 0.

  `runCheck` takes the step list and working folder, so tests can pass fake steps.
- **`Stop` hook wiring.** `.claude/settings.json` gains a `Stop` hook: `cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook stop`, with a timeout above `check`'s runtime (120s). No `SubagentStop`. Nothing in `plugin/`.
- **The push.** `.githooks/pre-push`, `#!/bin/sh`, mode 755, runs `npm run check`. `package.json` gets a `prepare` script that sets `core.hooksPath .githooks` only when `git rev-parse --git-dir` succeeds, and otherwise exits 0.
- **Closure check.** `specs` gains a `closure` subcommand: `--base <ref>` diffs the working folder's `HEAD` against the merge base with `<ref>` and reports each changed path outside `docs/specs/` and `docs/architecture/decisions/` as a JSON finding, exit 1 when there are any.
- **CI.** `.github/workflows/ci.yml`: `npm ci` → `npm run check` → `npm run build`, keeping the Node matrix. A further step, `if: startsWith(github.head_ref, 'close-spec-')`, runs `npm run specs -- closure --base origin/main`, with checkout fetching enough history for the merge base.
- **Merge rule.** A paragraph in the Code section of `AGENTS.md`: merge a PR only when CI is green on its head commit; never push with `--no-verify`; going public with required checks retires this rule. The commands table gains `npm run check`.
- **Ledgers.** `#32` 14b and 42b → `enforcer`, tests from the closure seam and the CI pin. Story ledger 37b, 38b, 39b → `enforcer`, tests from the `specs check` tests and the wiring pin. `#32` 8 stays waived to slice 5. No other row moves.
- **No requirement and no ADR.** Bind is tooling for building this repo, not product behaviour; the merge rule is cheap to reverse.
- **Refines the bind decision on one point.** That decision said the hook exits 2; research done after it found exit 2 unreliable with blank stdout, so the hook blocks with JSON and exit 0.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or committed text and config read in place.
- **Seam 1 (new): `runCheck` against a temporary git repo.** Fake steps (tiny scripts that pass or fail). `check`: every step runs after a failure, the summary names each, exit 1 on any failure, 0 on none. `hook stop`: silent on a clean, pushed tree; blocks on a dirty tree, on commits ahead of upstream, and on a branch with no upstream ahead of `origin/main`; silent on a green dirty tree; the reason names the failed step and stays under the cap; the `npm ci` reason when `node_modules` is missing; always exit 0. Prior art: the wiki hook tests.
- **Seam 2 (existing, extended): the specs command.** `closure` against a temporary git repo: passes on a branch changing only `docs/specs/` and `docs/architecture/decisions/`; reports a changed requirement, a research-wiki file and a source file. Prior art: `specs-check.test.ts`.
- **Seam 3 (existing): committed text and config read in place.** The `check` script's five steps; the `Stop` hook in `.claude/settings.json` running `hook stop`, and none in `plugin/`; `.githooks/pre-push` running `npm run check` and executable; `prepare` setting `core.hooksPath`; CI running `check` and the `close-spec-*` closure step; the merge rule and `--no-verify` ban in `AGENTS.md`; the **Binding check** glossary entry. Prior art: `toolchain.test.ts`, `committed-docs.test.ts`.
- `prepare` doing nothing outside a git checkout is tested by driving it in a temporary non-git folder.

## Out of Scope

- Going public and required status checks: a later step after slice 5's comment pruning, which retires the merge rule.
- Wiki lint in `check`, and `build` in `check`.
- `claude plugin validate --strict`, Biome over JSON, doc link and front-matter checks, coverage: slice 2.
- A check that a landed spec never changes (`#32` 8): slice 5.
- Evals, and an eval for the agent obeying the merge rule.
- A bypass for the `Stop` hook.

## Further Notes

- Rollout order:
  1. `src/check/` with `check` and `hook stop`, and their tests.
  2. Wire the `Stop` hook, `.githooks/pre-push` and `prepare`; switch CI to `check`.
  3. `specs closure` and its CI step.
  4. Merge rule, commands table and glossary.
  5. Fix whatever `check` turns up; move the ledger rows.
  6. Spec review on this spec; its ledger lands with the next PR or its closure.
- The research behind it is pooled in the local wiki page `projects/bind.md`. Its findings, restated: a `Stop` hook's JSON `decision: "block"` keeps Claude working, and Claude Code ends a turn after 8 consecutive blocks with no tool call between them ([hooks](https://code.claude.com/docs/en/hooks)); a non-zero `pre-push` aborts the push ([githooks](https://git-scm.com/docs/githooks)), but `--no-verify` skips it ([git-push](https://git-scm.com/docs/git-push)); `prepare` runs on `npm install` and `npm ci` ([npm scripts](https://docs.npmjs.com/cli/v10/using-npm/scripts)); protected branches on private repos need a paid plan ([GitHub's plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans)). So only CI binds unconditionally, and the written rule makes it bind at merge.

