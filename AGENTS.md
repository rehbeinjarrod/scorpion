# scorpion

A requirements management product, built by agents from the docs in this repo.

## Layout

**Inputs** drive the build and **outputs** are what it produces. Before changing an output, read the inputs it traces to.

| Path | Role | Holds |
|---|---|---|
| `docs/research/` | input, local only except its rules file and Obsidian dashboard | LLM-maintained research wiki. Read `docs/research/AGENTS.md` before writing there. |
| `docs/requirements/` | input | Product requirements |
| `docs/specs/` | input | Landed specs: the fixed record of each built spec, slices of the requirements. Specs are worked in their issue and land here at closure. Read `docs/specs/AGENTS.md` before reviewing or closing a spec. |
| `docs/architecture/` | input and output | ADRs in `decisions/`, system diagrams in `diagrams/`. Read `docs/architecture/AGENTS.md` before writing an ADR. |
| `docs/templates/docs/` | doc templates | Starting point for every new research report, wiki page, requirement and ADR |
| `docs/templates/product/` | output | Templates the product ships; tests read them in place as fixtures |
| `docs/guides/` | output | Diátaxis: `tutorials/`, `how-to/`, `reference/`, `explanation/`. `reference/features/` is the feature map: one file per feature, with its entry points and the tests that pin it |
| `schemas/` | generated output | JSON Schemas (2020-12) for front matter, generated from the Zod definitions in `src/schemas/` ([ADR 0003](docs/architecture/decisions/0003-zod-as-the-schema-source.md)). |
| `src/`, `scripts/` | output | Product code, including the shared wiki library in `src/wiki/` and the Markdown parsing, link and heading-anchor checking, and front-matter reading it shares with the always-run checks in `src/markdown/`, and the code commands share for running git in `src/git/`; thin repo scripts such as `scripts/wiki.ts` |
| `tests/` | output | Deterministic pass/fail tests |
| `evals/` | output | Scored evals of the product's LLM behaviour |
| `plugin/` | output | Shipped Agent Skills in `skills/<name>/SKILL.md`, with their `claude plugin eval` cases in `evals/`; hooks in `hooks/`; generated bundles in `dist/` |
| `.claude/skills/` | tooling | Skills for building and maintaining this repo |
| `.githooks/` | tooling | Git hooks for this repo: `pre-push` runs `npm run check`. `npm install` installs them through `prepare` |

## Code

TypeScript, run directly by Node (>=22.18) with type stripping, so write erasable syntax only: no `enum`, no runtime `namespace`, no parameter properties, no `paths` aliases. Import relative files with their `.ts` extension, and type-only imports with `import type`.

For a command's detail, run it with `--help`, alone or after a subcommand, such as `npm run wiki -- lint --help`: it prints the usage and does nothing else. Give every new command the same.

A command whose full run is costly, such as `mutate` or `specs pinned`, makes that run only with `--all`, and prints its usage and exits 2 when given no scope. Give the next such command the same.

| Command | Does |
|---|---|
| `npm run check` | Runs typecheck, lint, test, `check:generated`, `check:plugin`, `specs check` and `docs check`, and reports each; the `Stop` hook, `pre-push` and CI run it |
| `npm run check -- hook` | The repo's Claude Code hooks: `stop` blocks a red turn, `push` a push that skips `pre-push`, and `generated` a hand edit to a generated file |
| `npm run typecheck` | `tsc --noEmit`, strict |
| `npm run lint` | Biome check, with this repo's rules in `biome.json`; fails on any warning |
| `npm run format` | Biome fix and format |
| `npm test` | Runs `tests/**/*.test.ts`, and fails below the coverage floors in the `test` script |
| `node --test tests/<name>.test.ts` | Runs one test file, without the coverage floors |
| `npm run build` | Regenerates `schemas/*.json`, `plugin/dist/` and `plugin/LICENSE` from their sources |
| `npm run check:generated` | Fails when the committed generated files differ from a fresh build |
| `npm run check:plugin` | Runs `claude plugin validate --strict` on `plugin/` |
| `npm run specs -- check` | Checks every story ledger in `docs/specs/`, and that every landed spec has one |
| `npm run specs -- pinned <ledger>` or `--all` | Proves a ledger's rows are pinned, by applying each mutation and running the row's tests; the weekly workflow runs it with `--all` |
| `npm run specs -- closure --base <ref>` | Reports each change outside landed specs and ADRs; CI runs it on a PR from a `close-spec-` branch |
| `npm run history -- check --base <ref>` | Reports each forbidden change to an ADR, a landed spec or the plugin's `version`; CI runs it on every PR |
| `npm run mutate -- --base <ref>` or `--all` | Lists the mutants no test kills in `src/` outside `src/schemas/`; run it with a base as below, and the weekly workflow runs it with `--all` |
| `npm run docs -- check` | Checks the links, file names and front matter of the Markdown files git tracks |
| `npm run temp -- sweep` | Removes the `scorpion-*` folders a killed run of the tests, `specs pinned` or `mutate` left in the system temp folder |
| `npm run wiki -- lint [<file>]` | Checks the research wiki; `--fix` applies the safe fixes first |
| `npm run wiki -- review` | Lists what the weekly review of the research wiki settles |
| `npm run wiki -- move <page> <folder>` | Moves a wiki page to another PARA folder, changing nothing without `--apply` |
| `npm run wiki -- hook` | The research wiki's Claude Code hooks |

Raise the coverage floors in the `test` script only by hand.

The repo and the plugin are licensed under Apache-2.0: the root `LICENSE` holds its full text, with no `NOTICE` file, and `package.json`, which stays private, and `plugin.json` each declare `"license": "Apache-2.0"`.

The plugin's code ships as single-file esbuild bundles in `plugin/dist/`, committed, so the plugin installs with no install step; its hooks and skills call them through `${CLAUDE_PLUGIN_ROOT}`. Don't add a top-level `bin/`: claude.ai and Cowork refuse plugins that have one.

Bump `version` in `plugin/.claude-plugin/plugin.json` in any PR that changes shipped content under `plugin/`: patch for fixes, minor for new or changed skills. Installed users stay on the cached copy until it changes.

Tests drive a command's entry function (e.g. `runWiki` in `src/wiki/cli.ts`) against a temporary folder, and assert only on its output, exit code and the resulting files.

A test makes a temporary folder only with `makeTempFolder` in `tests/helpers/temp-folder.ts`, which removes it when the test ends; a test enforces this.

When your ticket changed code in `src/`, `scripts/` or `tests/`, spawn `pstack:comment-sicko` on your diff, after acting on the code review and before `mutate`. No comment in this repo defines a public API contract. Undo any change it makes that isn't to a comment, restore a comment only with proof that one of `comment-sicko`'s own exceptions applies, and reject a flag only when it is factually wrong, with the reason in your final message. Fix what it flags within your diff, and add a test or type for behaviour that only a deleted comment stated. When pstack isn't installed, say so in your final message and carry on.

When your ticket changed `src/` outside `src/schemas/`, run `npm run mutate -- --base origin/main` once, after acting on the code review and before finishing. For each survivor it lists, kill it with a test, simplify the code, or give the reason it stays in your final message. Don't run it again to check those answers: a survivor they introduce is left to a later run of the whole scope.

The mutation floor is `thresholds.break` in `stryker.config.json`. Set it from two runs with `--all` on one commit, taking the lower score rounded down. Raise it only by hand. `.github/workflows/weekly.yml` runs `npm run mutate -- --all` and `npm run specs -- pinned --all` each week, or when started by hand, and uploads each report. A red weekly run blocks no PR.

Pin every action a workflow uses to a full 40-character commit SHA, with its tag in a trailing comment, e.g. `actions/checkout@<sha> # v7.0.1`, so a moved tag can't change what runs. `npm test` fails on any other pin.

Never push with `--no-verify`.

## Conventions

[The conventions table](docs/agents/conventions.md) lists every rule in this file and the rules files, with the enforcer that holds it or "judgement".

When the operator corrects you, fix the mistake, add the rule to the table, and give it the strongest enforcer that works, with a test that proves it fails on a violation. A rule no check can hold is a judgement row.

Give a lifecycle a transition table, like those in `src/history/moves.ts`, only when all three hold:

- Its status is recorded in a file as one of a fixed set of values.
- Some change between two valid statuses is forbidden.
- A check can see the status before and after, and judge the move without knowing who approved it.

## Docs

`docs/` is the Obsidian vault, so everything docs-shaped goes under it, as plain Markdown. The vault stops at `docs/` because Obsidian loads every folder in a vault, and its "Excluded files" setting only hides them from search and the graph.

- Link with Markdown links and paths relative to the current file, e.g. `[ADR 0001](../architecture/decisions/0001-markdown-links-with-relative-paths.md)` ([ADR 0001](docs/architecture/decisions/0001-markdown-links-with-relative-paths.md)).
- Name files in kebab-case.
- Open every doc with YAML frontmatter carrying `type`, `status`, `date` and `tags`, as the templates do. Research wiki sources and pages follow the wiki's own schemas instead.
- List every entry point in the front matter of exactly one file in `docs/guides/reference/features/`, under its main feature. [CONTEXT.md](CONTEXT.md) defines both terms. Another feature that uses it links to that file. Each file has the sections "What you get", "How to use it" and "What you should see", in that order. `tests/feature-map.test.ts` reads entry points from the files that define them, and names any that is missing as the map should list it.
- Record a decision as an ADR only when it passes the three tests in `docs/architecture/AGENTS.md`.

## Research is local only

Research output is a report: capture it, then ingest it, following [the wiki's rules](docs/research/AGENTS.md).

`docs/research/` is git-ignored except for its rules file and its Obsidian dashboard, `dashboard.base` ([ADR 0002](docs/architecture/decisions/0002-local-only-research-wiki.md)). Its content exists only in this checkout: clones, worktrees and cloud sessions start without it, so carry on from the committed docs when it's missing.

- Search it by naming the path, e.g. `grep -rn term docs/research`. Repo-wide `grep` skips ignored folders.
- When a committed doc uses a research finding, restate the finding and cite its primary source. Committed docs link only to committed files and external URLs.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on rehbeinjarrod/scorpion, managed with the `gh` CLI. See [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

The five default labels, each named after its role: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

### Domain docs

Single-context: a root `CONTEXT.md`, with ADRs in `docs/architecture/decisions/`. See [docs/agents/domain.md](docs/agents/domain.md).
