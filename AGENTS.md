# scorpion

A requirements management product, built by agents from the docs in this repo.

## Layout

**Inputs** drive the build and **outputs** are what it produces. Before changing an output, read the inputs it traces to.

| Path | Role | Holds |
|---|---|---|
| `docs/research/` | input, local only except its rules file and Obsidian dashboard | LLM-maintained research wiki. Read `docs/research/AGENTS.md` before writing there. |
| `docs/requirements/` | input | Product requirements, and in `business-rules/` the business rules they point up to. Read `docs/requirements/AGENTS.md` before writing either. |
| `docs/specs/` | input | Landed specs: the fixed record of each built spec, slices of the requirements. Specs are worked in their issue and land here at closure. Read `docs/specs/AGENTS.md` before working on a spec or changing a ledger. |
| `docs/architecture/` | input and output | ADRs in `decisions/`, system diagrams in `diagrams/`. Read `docs/architecture/AGENTS.md` before writing an ADR. |
| `docs/templates/docs/` | doc templates | Starting point for every new research report, wiki page, requirement, business rule and ADR |
| `docs/templates/product/` | output | Templates the product ships; tests read them in place as fixtures |
| `docs/guides/` | output | Diátaxis: `tutorials/`, `how-to/`, `reference/`, `explanation/`. `reference/features/` is the feature map: one file per feature, with its entry points and the tests that pin it |
| `schemas/` | generated output | JSON Schemas (2020-12) for front matter, generated from the Zod definitions in `src/schemas/` ([ADR 0003](docs/architecture/decisions/0003-zod-as-the-schema-source.md)). |
| `src/`, `scripts/` | output | Product code, including the shared wiki library in `src/wiki/` and the Markdown parsing, link and heading-anchor checking, and front-matter reading it shares with the always-run checks in `src/markdown/`, and the code commands share for running git and naming or marking temporary folders in `src/git/`; thin repo scripts such as `scripts/wiki.ts` |
| `tests/` | output | Deterministic pass/fail tests |
| `evals/` | output | Scored evals of the product's LLM behaviour: cases in `cases/`, the fixture wiki they share in `fixtures/wiki/`, results in `ledger.json`, and the generated, git-ignored eval plugin in `plugin/` |
| `plugin/` | output | Shipped Agent Skills in `skills/<name>/SKILL.md`, with their `claude plugin eval` cases in `evals/`; hooks in `hooks/`; generated bundles in `dist/` |
| `.claude/skills/` | tooling | Skills for building and maintaining this repo |
| `.githooks/` | tooling | Git hooks for this repo: `pre-push` runs `npm run check`. `npm install` installs them through `prepare` |

## Code

TypeScript, run directly by Node (>=22.18) with type stripping, so write erasable syntax only: no `enum`, no runtime `namespace`, no parameter properties, no `paths` aliases.

For a command's detail, run it with `--help`, alone or after a subcommand, such as `npm run wiki -- lint --help`: it prints the usage and does nothing else. Give every new command the same.

A command whose full run is costly, such as `mutate` or `specs pinned`, makes that run only with `--all`, and prints its usage and exits 2 when given no scope. Give the next such command the same.

| Command | Does |
|---|---|
| `npm run check` | Runs typecheck, lint, test, `check:generated`, `check:plugin`, `specs check`, `docs check` and `evals check`, and reports each; the `Stop` hook, `pre-push` and CI run it |
| `npm run check -- hook` | The repo's Claude Code hooks: `stop` blocks a red turn, `push` a push that skips `pre-push`, and `generated` a hand edit to a generated file |
| `npm run typecheck` | `tsc --noEmit`, strict |
| `npm run lint` | Biome check, with this repo's rules in `biome.json`; fails on any warning |
| `npm run format` | Biome fix and format |
| `npm test` | Runs `tests/**/*.test.ts`, fails below the coverage floors in the `test` script, and removes its `scorpion-coverage-*` folder when it ends |
| `node --test tests/<name>.test.ts` | Runs one test file, without the coverage floors |
| `npm run build` | Regenerates `schemas/*.json`, `plugin/dist/` and `plugin/LICENSE` from their sources |
| `npm run check:generated` | Fails when the committed generated files differ from a fresh build |
| `npm run check:plugin` | Runs `claude plugin validate --strict` on `plugin/` |
| `npm run specs -- check` | Checks every story ledger in `docs/specs/`, and that every landed spec has one |
| `npm run specs -- pinned <ledger>`, `--base <ref>` or `--all` | Proves a ledger's rows, or those a change touches, are pinned, by applying each mutation and running the row's tests; the weekly workflow runs `--all` |
| `npm run specs -- closure --base <ref>` | Reports a closure that lands no spec, or changes anything but its spec, ledger, ADRs and rows marked superseded; CI runs it on `close-spec-` branches |
| `npm run history -- check --base <ref>` | Reports each forbidden change to an ADR, a requirement, a business rule, a landed spec or the plugin's `version`; CI runs it on every PR |
| `npm run mutate -- --base <ref>` or `--all` | Lists the mutants no test kills in `src/` outside `src/schemas/`; run it with a base as below, and the weekly workflow runs it with `--all` |
| `npm run docs -- check` | Checks the links, file names and front matter of the Markdown files git tracks |
| `npm run evals -- check` | Fails on a missing or orphan ledger entry, a bad tag or grader, or a declared input or core naming nothing; lists stale cases |
| `npm run evals -- stale` | Lists the eval cases whose case environment changed since their recorded result; `--base <ref>` splits off those changed since the merge base, with causes |
| `npm run evals -- rehash` | Moves each eval case fresh under the previous hash function to its new hash; by hand, on the PR changing the hash, never in CI |
| `npm run evals -- scaffold <case> <workspace>` | Lays an eval case's workspace: the CLIs it uses as bundles, a generated `package.json`, its declared inputs and its own files |
| `npm run evals -- fake-gh <workspace>` | Adds a bare `origin` and puts the fake `gh` on `PATH` through `$HOME/.bashrc`; only a case's scaffold script runs it |
| `npm run evals -- run --stale`, `--stale --base <ref>`, `--case <glob>` or `--all` | Runs the canary case, then the chosen eval cases, on the pinned `claude`, and records their results in `evals/ledger.json`, unless given `--no-record` |
| `npm run temp -- sweep` | Removes leftover `scorpion-*` folders and `evals scaffold` workspaces from the temp folder and `.scorpion-evals-*` folders from home, then prints the temp file system's space |
| `npm run wiki -- lint [<file>]` | Checks the research wiki; `--fix` applies the safe fixes first |
| `npm run wiki -- review` | Lists what the weekly review of the research wiki settles |
| `npm run wiki -- move <page> <folder>` | Moves a wiki page to another PARA folder, changing nothing without `--apply` |
| `npm run wiki -- copies <page>` | Lists each run of five or more words a draft on stdin shares, unquoted, with the clippings behind a wiki page |
| `npm run wiki -- hook` | The research wiki's Claude Code hooks |

Raise the coverage floors in the `test` script only by hand.

The plugin's code ships as single-file esbuild bundles in `plugin/dist/`, committed, so the plugin installs with no install step; its hooks and skills call them through `${CLAUDE_PLUGIN_ROOT}`.

Bump `version` in `plugin/.claude-plugin/plugin.json` in any PR that changes shipped content under `plugin/`: patch for fixes, minor for new or changed skills. Installed users stay on the cached copy until it changes.

Tests drive a command's entry function (e.g. `runWiki` in `src/wiki/cli.ts`) against a temporary folder, and assert only on its output, exit code and the resulting files.

When your diff breaks a story ledger's row, make any of these edits that fits, in the same commit, so `check` stays green:

- The name and file of a test your diff renamed or moved.
- The file of mutation text your diff moved word for word.
- Mutation text your diff reworded, and its replacement where that repeats the old words.

Change nothing else in a row. The proof below lists every row you edit under `judge`, so it is still judged.

When your diff deleted a test a row names, or the text it mutates, and nothing takes its place, leave the row for the agent that judges the proof. Say in the commit message that `check` is red and which rows cause it.

When your ticket changed code in `src/`, `scripts/` or `tests/`, spawn `pstack:comment-sicko` on your diff, after acting on the code review and before `mutate`. No comment in this repo defines a public API contract. Undo any change it makes that isn't to a comment, restore a comment only with proof that one of `comment-sicko`'s own exceptions applies, and reject a flag only when it is factually wrong, with the reason in your final message. Fix what it flags within your diff, and add a test or type for behaviour that only a deleted comment stated. When pstack isn't installed, say so in your final message and carry on.

When your ticket changed `src/` outside `src/schemas/`, run `npm run mutate -- --base origin/main` once, after acting on the code review and before the proof. For each survivor it lists, kill it with a test, simplify the code, or give the reason it stays in your final message. Don't run it again to check those answers: a survivor they introduce is left to a later run of the whole scope.

After acting on the code review, `comment-sicko` and `mutate`, commit your work, then run the **proof**, `npm run specs -- pinned --base origin/main`. When it lists any row under `judge`, spawn one fresh `general-purpose` agent, not a fork, so your context doesn't shape its judgement, and have it call the `review-ledger` skill with all of those rows, the proof's JSON and `origin/main` as the base. Put the JSON your run printed in its prompt, and don't run the proof again to get it. Commit what it hands back. When `judge` is empty, start no agent. Never repair a finding of the proof yourself, such as by re-pinning its row: leave it to that agent. In your final message, say how many rows were settled and how many judged, counting each row once across every proof, and give each row change with its reason.

Run the proof again after any later commit, except the ledger agent's own and one that only records eval results. When it lists a row under `judge` that no earlier proof did, or a new `proof-finding` on one already judged, resume the same ledger agent with those rows and the new JSON, or start one as above if none has run. When it lists neither, start and resume no agent.

When your ticket adds or edits an eval case, run it on your branch as the last step of the build, after the proof and any ledger agent, without asking the operator. Pick the cases from the causes `npm run evals -- stale --base origin/main` gives under `changed`: a new case has the cause `new case`, and an edited one has its own folder among its causes. With neither, run no evals. Otherwise run `npm run evals -- run --stale --base origin/main` with a `--case` glob for each new case's skill, such as `--case 'pr/*'`, and one for each edited case, such as `--case pr/<case>`. Leave every other stale case for the PR to list. Commit the results in `evals/ledger.json` on the ticket's branch.

The build isn't finished until each new case has a `pass` verdict, so fix one that fails. Repeat the run for a case it lists under `rerun`, which has no result. Run an existing case that fails once more, by `--case` without `--stale`. If it fails again, fix it, or give both results in your final message. When a regressed case leads to a fix, commit it, then repeat the same eval run, still as the last step.

When the machine can't run evals, such as with no token or a failing canary, say in your final message which cases haven't run and why, and finish the build.

The mutation floor is `thresholds.break` in `stryker.config.json`. Set it from two runs with `--all` on one commit, taking the lower score rounded down. Raise it only by hand. `.github/workflows/weekly.yml` runs `npm run mutate -- --all` and `npm run specs -- pinned --all` each week, or when started by hand, and uploads each report. A red weekly run blocks no PR.

## Conventions

[The conventions table](docs/agents/conventions.md) lists the enforced rules only, from this file and the rules files, each with the enforcer that holds it and the tests that prove it. What you must judge is in this file and the rules files.

When the operator corrects you, fix the mistake and give the rule the strongest enforcer that works, with a test that proves it fails on a violation, and a row in the table. When no check can hold the rule, put it in the nearest rules file.

Give a lifecycle a transition table, like those in `src/history/moves.ts`, only when all three hold:

- Its status is recorded in a file as one of a fixed set of values.
- Some change between two valid statuses is forbidden.
- A check can see the status before and after, and judge the move without knowing who approved it.

## Docs

`docs/` is the Obsidian vault, so everything docs-shaped goes under it, as plain Markdown. The vault stops at `docs/` because Obsidian loads every folder in a vault, and its "Excluded files" setting only hides them from search and the graph.

- Link with Markdown links and paths relative to the current file, e.g. `[ADR 0001](../architecture/decisions/0001-markdown-links-with-relative-paths.md)` ([ADR 0001](docs/architecture/decisions/0001-markdown-links-with-relative-paths.md)).
- Open every doc with YAML frontmatter carrying `type`, `status`, `date` and `tags`, as the templates do. Research wiki sources and pages follow the wiki's own schemas instead.
- List every entry point in the front matter of exactly one file in `docs/guides/reference/features/`, under its main feature. [CONTEXT.md](CONTEXT.md) defines both terms.
- Record a decision as an ADR only when it passes the three tests in the `write-adr` skill.

## Research is local only

Research output is a report: capture it, then ingest it, following [the wiki's rules](docs/research/AGENTS.md).

`docs/research/` is git-ignored except for its rules file and its Obsidian dashboard, `dashboard.base` ([ADR 0002](docs/architecture/decisions/0002-local-only-research-wiki.md)). Never force it past `.gitignore`. Its content exists only in this checkout: clones, worktrees and cloud sessions start without it, so carry on from the committed docs when it's missing.

- Search it by naming the path, e.g. `grep -rn term docs/research`. Repo-wide `grep` skips ignored folders.
- When a committed doc uses a research finding, restate the finding and cite its primary source.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on rehbeinjarrod/scorpion, managed with the `gh` CLI. See [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

The five default labels, each named after its role: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

### Domain docs

Single-context: a root `CONTEXT.md`, with ADRs in `docs/architecture/decisions/`. See [docs/agents/domain.md](docs/agents/domain.md).
