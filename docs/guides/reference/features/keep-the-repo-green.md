---
type: feature
status: current
date: 2026-12-08
tags: [feature, tooling]
entry-points:
  - npm run check
  - npm run check -- hook
  - npm run typecheck
  - npm run lint
  - npm run format
  - npm test
  - npm run docs -- check
  - npm run history -- check
  - npm run mutate
  - .claude/settings.json PreToolUse node scripts/check.ts hook push
  - .claude/settings.json PreToolUse node scripts/check.ts hook generated
  - .claude/settings.json Stop node scripts/check.ts hook stop
  - .githooks/pre-push
tests:
  - file: tests/check.test.ts
    name: "runs every step in order and exits 0 when all pass"
  - file: tests/check.test.ts
    name: "runs every step after a failure, names each failed step and exits 1"
  - file: tests/check-stop-hook.test.ts
    name: "blocks a red check on a tree with an uncommitted change"
  - file: tests/check-stop-hook.test.ts
    name: "after check passes on a clean tree, is silent without running a step"
  - file: tests/check-stop-hook.test.ts
    name: "blocks saying the check timed out and naming each unfinished step, whose process has ended"
  - file: tests/check-stop-hook.test.ts
    name: "stops the test run behind npm test at the limit without leaving its scorpion-coverage-* folder"
  - file: tests/check-push-hook.test.ts
    name: "refuses a push with --no-verify in any position"
  - file: tests/check-generated-hook.test.ts
    name: "refuses an Edit or Write in schemas/ or plugin/dist/, by absolute or relative path"
  - file: tests/help.test.ts
    name: "every command prints its usage and exits 0, alone and after a subcommand"
  - file: tests/help.test.ts
    name: "--help runs no step, makes no clone and changes no file"
  - file: tests/pre-push.test.ts
    name: "aborts the push while npm run check fails"
  - file: tests/code-conventions.test.ts
    name: "passes code that keeps every convention"
  - file: tests/code-conventions.test.ts
    name: "fails on a Biome warning"
  - file: tests/code-conventions.test.ts
    name: "fails on an enum, which lint leaves to it"
  - file: tests/toolchain.test.ts
    name: "below a floor makes npm test exit 1, though every test passes"
  - file: tests/toolchain.test.ts
    name: "is measured over src and scripts, with floors for lines, branches and functions"
  - file: tests/test-run.test.ts
    name: "keeps its coverage data in a scorpion-coverage-* folder directly in the temp folder, gone after a passing run"
  - file: tests/test-run.test.ts
    name: "removes the folder after a failing run, and exits with the tests' exit code"
  - file: tests/test-run.test.ts
    name: "stopped by a signal, ends the tests, removes the folder and exits 1"
  - file: tests/test-run.test.ts
    name: "gives two runs at once a folder each"
  - file: tests/test-run.test.ts
    name: "passes the tests' output through"
  - file: tests/test-run.test.ts
    name: "the script behind npm test passes both of the tests' outputs through"
  - file: tests/test-run.test.ts
    name: "exits 1 when Node's test runner is killed"
  - file: tests/test-run.test.ts
    name: "fails below a coverage floor it is given, though every test passes"
  - file: tests/docs-check.test.ts
    name: "reports a missing file and a missing heading anchor as JSON findings, and exits 1"
  - file: tests/history-check.test.ts
    name: "editing a landed spec is a finding"
  - file: tests/mutate.test.ts
    name: "mutates only the changed lines in scope, lists each survivor and unreached mutant, exits 0 and leaves the checkout as it was"
  - file: tests/mutate.test.ts
    name: "on a branch, are only those that can reach the change, so a failing one that can't doesn't stop it"
  - file: tests/mutate.test.ts
    name: "exits 2 naming the limit and its setting, with no stack trace, when the initial run times out, and leaves nothing behind"
  - file: tests/mutate.test.ts
    name: "with neither --base nor --all, or with both, prints its usage, exits 2 and makes no clone"
  - file: tests/weekly-workflow.test.ts
    name: "the mutate job covers the whole scope on Node 24, and uploads its report even when it fails"
  - file: tests/workflow-pins.test.ts
    name: "every uses: in the repo's workflows is pinned to a full commit SHA, with its tag in a trailing comment"
  - file: tests/workflow-pins.test.ts
    name: "names the file and line of each uses: pinned to a tag or a short SHA, or with no tag in a trailing comment"
  - file: tests/temp-folder.test.ts
    name: "removes its folder after a passing test"
  - file: tests/committed-docs.test.ts
    name: "the root AGENTS.md commands table lists the temp sweep"
  - file: tests/committed-docs.test.ts
    name: "the root AGENTS.md commands table has a row for every npm command the feature map lists"
  - file: tests/committed-docs.test.ts
    name: "the root AGENTS.md commands table says npm test holds the coverage floors and removes its coverage folder"
  - file: tests/feature-map.test.ts
    name: "every entry point belongs to exactly one feature, and every name in the map exists"
  - file: tests/feature-map.test.ts
    name: "names every test that pins a story of the spec on what the clean-up skill sweeps"
---

# Keep the repo green

## What you get

Broken work stopped before it reaches `main`. One command checks the code, tests, generated files, plugin and docs, and hooks run it when an agent ends its turn or anyone pushes.

## How to use it

Run `npm run check`. `npm install` sets up the `pre-push` hook, and Claude Code loads the others from the repo's settings.

Add `--help` to any command, alone or after a subcommand, such as `npm run docs -- check --help`, for its usage. It prints the usage, exits 0 and does nothing else.

While you work, run one part at a time:

- `npm run typecheck`, `npm run lint` and `npm test` check the code. `npm run format` fixes what lint can fix.
- `node --test tests/<name>.test.ts` runs one test file, without the coverage floors.
- `npm run docs -- check` checks the links, names and front matter of the docs, and the links between requirements and business rules.

The other steps have homes of their own: `npm run specs -- check` is in [Review and close a spec](review-and-close-a-spec.md), and `npm run check:generated` and `npm run check:plugin` are in [Build the plugin](build-the-plugin.md).

Two checks compare a branch with its base, and aren't steps of `npm run check`:

- `npm run history -- check --base origin/main` reports forbidden changes to ADRs, requirements, business rules and landed specs, and a missing plugin version bump. CI runs it on every PR.
- `npm run mutate -- --base origin/main` lists changes to your new code that no test notices. Run it once, before `npm run specs -- pinned --base origin/main`, so that its answers are proven too. With a base it runs only the test files that can reach a file you changed through their imports, and any whose imports it can't follow; with `--all`, every one. `npm run mutate -- --all` covers the whole scope instead, which takes hours on a GitHub runner (2.5 and 4 when measured). The weekly workflow in GitHub Actions does that, and you can start it by hand there. With neither `--base` nor `--all`, or with both, `mutate` prints its usage, exits 2 and runs nothing, so leaving something out never starts the long run.

## What you should see

- **From `npm test`**: the tests' output and exit code, and exit 1 below a coverage floor. The run keeps its temporary files, coverage data included, in a `scorpion-coverage-*` folder of its own in the system temp folder, and removes it when it ends or is stopped. One a killed run leaves goes at the next sweep: see [Raise a PR and clean up](raise-a-pr-and-clean-up.md). A workflow action not pinned to a full commit SHA, with its tag in a trailing comment, is a failure naming its file and line.
- **From `npm run check`**: each step's output, then a `pass` or `FAIL` line per step, and exit 1 when any failed. A pass on a clean tree also records the commit, in the checkout's own git folder. The next pass replaces the record, and a red run on that clean commit removes it.
- **From the hooks**: an agent can't end its turn while the check is red and its work is uncommitted or unpushed. The hook says nothing and runs nothing when the tree is clean and either has nothing to push or is at the recorded commit, so a commit that passed isn't checked again each turn. It has 300 seconds: after 285 it ends the steps it started and blocks, saying the check timed out and naming the steps that hadn't finished. It records no pass then, so the next turn checks again. It asks a step to end first, so `npm test` removes its temporary folder, and kills what is still running 8 seconds later. Pushes and CI ignore the record and always run the full check. A red push is aborted, and an agent's `git push --no-verify` is refused. An agent's `Edit` or `Write` to a generated file in `schemas/` or `plugin/dist/` is refused before it happens, with where its source is and to run `npm run build`; `npm run check:generated` still catches any other hand edit. These three Claude Code hooks are modes of `npm run check -- hook`: `stop`, `push` and `generated`. Its fourth, `review`, blocks nothing: it reminds an agent building a ticket to finish the build ([Review and close a spec](review-and-close-a-spec.md)).
- **From `docs` and `history`**: JSON `findings`, and exit 1 when there are any.
- **From `npm run mutate`**: JSON `survivors`, each with its file, line, original and replacement. With a base it exits 0 whatever it lists; with `--all`, it exits 1 when the score is below the floor. StrykerJS first runs the tests with nothing mutated: when that hits its limit, `dryRunTimeoutMinutes` in `stryker.config.json`, `mutate` says so and exits 2. A weekly run keeps that JSON as an artifact, and GitHub notifies you when the run fails.
