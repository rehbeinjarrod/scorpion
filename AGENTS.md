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
| `npm run check` | Runs typecheck, lint, test, `check:generated`, `check:plugin`, `specs check` and `docs check`, every step even after a failure, then a pass/FAIL summary line per step; exit 1 when any failed. Leaves out wiki lint and build, so it changes no file. CI runs it, and so does the repo's `Stop` hook (`node scripts/check.ts hook stop`), which blocks an agent ending its turn red while the tree is dirty or unpushed, and `.githooks/pre-push`, which aborts a red push; `npm install` and `npm ci` install it through `prepare`, which points `core.hooksPath` at `.githooks`. The repo's `PreToolUse` hook on `Bash` (`node scripts/check.ts hook push`) runs none of the steps: it refuses an agent's `git push` that skips `pre-push`, with `--no-verify` or `-c core.hooksPath=…`. Its `PreToolUse` hook on `Edit` and `Write` in `schemas/` and `plugin/dist/` (`node scripts/check.ts hook generated`) refuses an agent's hand edit to a generated file, and says where its source is |
| `npm run typecheck` | `tsc --noEmit`, strict |
| `npm run lint` | Biome check; exit 1 on any error or warning, but not on info. Beyond Biome's defaults, such as a type imported without `import type`, it fails on a relative import without its real extension, a code file not named in kebab-case, an `as` cast other than `as const` in `src/` or `scripts/`, and, in `src/`, `console` or an import from anywhere but the file's own folder, `src/schemas/`, `src/markdown/`, `src/git/` and packages, and in `src/wiki/presence.ts` an import of anything but a Node built-in |
| `npm run format` | Biome fix and format |
| `npm test` | `node:test` over `tests/**/*.test.ts`, with Node's built-in coverage of the `src/**` and `scripts/**` files the tests load; exit 1 when a test fails, or when line, branch or function coverage is below its floor in the `test` script. Raise the floors by hand. To run one file without the floors: `node --test tests/<name>.test.ts` |
| `npm run build` | Regenerates `schemas/*.json` and the plugin's bundles in `plugin/dist/` with esbuild, the notices of every third-party package the bundles include in `plugin/dist/third-party-notices.txt`, from each package's own licence file, or its README's License section when it ships none, with the MIT permission text added when the package declares MIT, found through esbuild's metafile, and `plugin/LICENSE`, a copy of the root `LICENSE` |
| `npm run check:generated` | Fails when the committed `schemas/*.json`, `plugin/dist/` files or `plugin/LICENSE` differ from a fresh build |
| `npm run check:plugin` | Runs `claude plugin validate --strict` on `plugin/`, so a warning fails like an error, with the Claude Code CLI pinned in `devDependencies` |
| `npm run specs -- check` | Checks every story ledger in `docs/specs/`: its schema (which requires mutations on every row that names tests), that each test it names exists, and that each mutation's text appears exactly once in its file; once its spec has landed, also its file name and a row for each of the spec's stories, and that every landed spec has one and is named in kebab-case after its title; JSON findings, exit 1 when there are any |
| `npm run specs -- pinned <ledger>` or `--all` | Proves that the rows of one ledger, or with `--all` of every ledger in `docs/specs/`, are pinned: runs each row's named tests, then applies its mutations one at a time and runs them again. Reports a mutation none of them catches, and a named test that catches no mutation, doesn't run, or fails with nothing mutated; skips a row that names no tests. Works in a throwaway clone in the system temp folder, holding the checkout's files as they stand, uncommitted and untracked ones included but not ignored ones, so the checkout never changes. JSON findings, exit 1 when there are any. With neither, or both, it prints its usage and exits 2. Not a step of `npm run check`: the weekly workflow runs it with `--all` |
| `npm run specs -- closure --base <ref>` | Diffs `HEAD` against its merge base with `<ref>` and reports each changed path outside `docs/specs/` and `docs/architecture/decisions/`; JSON findings, exit 1 when there are any. CI runs it with `--base origin/main` on a PR from a `close-spec-` branch |
| `npm run history -- check --base <ref>` | Compares `HEAD` with its merge base with `<ref>` and reports each forbidden change: an ADR move its transition table in `src/history/moves.ts` doesn't list, or one that changes more than the table allows; an edit, rename or deletion of a landed spec; and a change under `plugin/`, outside `plugin/evals/`, without a higher `version`. An accepted, rejected or superseded ADR and a landed spec may still change a link's target. JSON findings, exit 1 when there are any. Not a step of `npm run check`: CI runs it with `--base origin/main` on every PR |
| `npm run mutate -- --base <ref>` or `--all` | Runs StrykerJS, configured in `stryker.config.json`, on `src/` outside `src/schemas/`, and lists each survivor, those no test reaches included, with its file, line, original and replacement. With a base, it makes only the mutants that start or end on a line changed since the merge base with `<ref>`, uncommitted and untracked work included, says so when no such line is in scope, and exits 0 whatever it finds. With `--all`, it covers the whole scope, which takes hours on a GitHub runner (2.5 and 4 when measured), and exits 1 when the score is below the floor, `thresholds.break`. With neither, or both, it prints its usage and exits 2. Works in a throwaway clone, as `specs pinned` does. Prints JSON, exit 2 when StrykerJS can't finish, such as on a red test. Not a step of `npm run check`: the weekly workflow runs it with `--all` |
| `npm run docs -- check` | Checks every relative link in every Markdown file git tracks, leaving out research-wiki content but keeping its rules file: each must reach a file git tracks, staged ones included, or a folder holding one, and each heading anchor a heading in it, matched as wiki lint matches them. External URLs aren't fetched. In the same files, reports a wikilink or embed whose target names one of them, by file name or path, with or without `.md`, outside code spans and code blocks; and a file name, folders aside, that isn't kebab-case or exactly `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `README.md` or `SKILL.md`. Also checks front matter on every Markdown file git tracks under `docs/`, leaving out `AGENTS.md` files, `docs/templates/` and `docs/research/`: ADRs against the ADR schema, with a `spec` path that must reach a file git tracks, landed specs against the spec schema, files in `docs/guides/reference/features/` against the feature schema, and the rest against the common `doc` schema; JSON findings, exit 1 when there are any |
| `npm run temp -- sweep` | Removes the `scorpion-*` folders a killed run of the tests, `specs pinned` or `mutate` left in the system temp folder: only folders directly in it, owned by the current user and at least an hour old. JSON lists of what it removed and what it couldn't, exit 1 when it couldn't remove one |
| `npm run wiki -- lint [<file>]` | Checks the research wiki, or only one file's findings; JSON findings, exit 1 when there are any. `--fix` applies the safe fixes first |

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
