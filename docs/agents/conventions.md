---
type: agent-guide
status: accepted
date: 2026-12-08
tags: [agents]
---

# Conventions

This table lists the enforced rules only. Each row is a rule from the root [AGENTS.md](../../AGENTS.md), the rules files for [architecture](../architecture/AGENTS.md), [requirements](../requirements/AGENTS.md), [specs](../specs/AGENTS.md) and the [research wiki](../research/AGENTS.md), or the core skills those files send you to, the **enforcer** that holds it (see [CONTEXT.md](../../CONTEXT.md)), and the tests that prove it. Those files hold every rule you must judge, and leave out an enforced rule whose check runs by the end of your turn and whose message gives the fix and any reason the rule had.

- **Enforcer**: the one check that fails when the rule is broken, named in code: a `tsc` option, a Biome rule, a script, a hook or a GitHub setting.
- **Test**: the test that proves the enforcer fails on a violation, as its file and its title, each in code. Separate several with `<br>`. A GitHub setting, which no test reaches, links instead to the comment on one of this repo's issues that shows it read back from GitHub.

[tests/conventions.test.ts](../../tests/conventions.test.ts) fails on a row that says `judgement`, names no enforcer, names neither a test nor a link to a comment on one of this repo's issues, or names a test that doesn't exist. Whether every enforced rule is listed is itself a judgement, held by code review.

## Repo and code

From the root [AGENTS.md](../../AGENTS.md). `npm run mutate` is not a step of `npm run check`, and holds its floor only with `--all`: the weekly workflow runs it that way, and you run it with a base.

| Rule | Enforcer | Test |
|---|---|---|
| Never edit `schemas/` by hand: change `src/schemas/` and build | `npm run check:generated` | `tests/toolchain.test.ts` `fails when a committed schema differs from the one generated from Zod` |
| Commit the plugin's bundles in `plugin/dist/` as a fresh build gives them | `npm run check:generated` | `tests/toolchain.test.ts` `fails when a committed bundle differs from a fresh build` |
| Commit the plugin's licence copy and third-party notices as a fresh build gives them | `npm run check:generated` | `tests/toolchain.test.ts` `fails when the plugin's licence copy differs from a fresh build`<br>`tests/toolchain.test.ts` `fails when the notices file differs from a fresh build` |
| The plugin's licence is a copy of the root `LICENSE`, and its notices name every third-party package its bundles include | `npm test` | `tests/plugin.test.ts` `the plugin's licence is a copy of the root LICENSE`<br>`tests/plugin.test.ts` `the notices name every third-party package the bundles include` |
| The repo and plugin are Apache-2.0: the full text in a root `LICENSE`, no `NOTICE`, and `Apache-2.0` in `package.json`, which stays private, and `plugin.json` | `npm test` | `tests/licence.test.ts` `LICENSE is the Apache-2.0 text and there is no NOTICE`<br>`tests/licence.test.ts` `package.json is Apache-2.0 and private`<br>`tests/licence.test.ts` `plugin.json is Apache-2.0`<br>`tests/licence.test.ts` `names each licence problem and says how to fix it` |
| Write erasable syntax only: no `enum`, runtime `namespace` or parameter properties | `tsc` `erasableSyntaxOnly` | `tests/code-conventions.test.ts` `fails on an enum, which lint leaves to it`<br>`tests/code-conventions.test.ts` `fails on a runtime namespace, which lint leaves to it`<br>`tests/code-conventions.test.ts` `fails on a parameter property, which lint leaves to it` |
| Import relative files with their real `.ts` extension | Biome `useImportExtensions` | `tests/code-conventions.test.ts` `fails on a relative import with no extension`<br>`tests/code-conventions.test.ts` `fails on a .js extension for a .ts file` |
| Import types with `import type` | Biome `useImportType` | `tests/code-conventions.test.ts` `fails on a class used only as a type, imported without import type`<br>`tests/code-conventions.test.ts` `fails on an inline type import, without import type`<br>`tests/code-conventions.test.ts` `fails on a namespace import used only for types, without import type` |
| Leave no Biome warning | `biome check --error-on-warnings` | `tests/code-conventions.test.ts` `fails on a Biome warning` |
| Name code files in kebab-case | Biome `useFilenamingConvention` | `tests/code-conventions.test.ts` `fails on a code file not named in kebab-case` |
| No `as` cast but `as const` in `src/` or `scripts/` | Biome `noUnsafeTypeAssertion` | `tests/code-conventions.test.ts` `fails on a cast in src and in scripts`<br>`tests/code-conventions.test.ts` `fails on a cast to a wider type or through unknown, not only a narrowing one` |
| No `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` or `Stryker disable` comment in `src/`, `scripts/` or `tests/`: fix the cause | `npm test` | `tests/suppression-comments.test.ts` `no file in src, scripts or tests has a suppression comment`<br>`tests/suppression-comments.test.ts` `a suppression comment fails in line and block form, naming its file and line and saying to fix the cause`<br>`tests/suppression-comments.test.ts` `a suppression comment fails in src, scripts and tests, at any depth` |
| A file in `src/` imports only from its own folder, `src/schemas/`, `src/markdown/`, `src/git/` and packages | Biome `noRestrictedImports` | `tests/code-conventions.test.ts` `fails on a command folder importing another, and says where to move shared code`<br>`tests/code-conventions.test.ts` `fails on an import across the boundary of a src folder no config lists`<br>`tests/code-conventions.test.ts` `fails on a shared folder importing a command folder`<br>`tests/code-conventions.test.ts` `fails on src importing from outside src, or through a path that leaves it` |
| `src/wiki/presence.ts` imports only Node built-ins | Biome `noRestrictedImports` | `tests/code-conventions.test.ts` `fails on the wiki's presence check importing anything but a Node built-in` |
| No `console` in `src/` | Biome `noConsole` | `tests/code-conventions.test.ts` `fails on console in src` |
| Keep line, branch and function coverage above their floors | `npm test` | `tests/toolchain.test.ts` `below a floor makes npm test exit 1, though every test passes` |
| Every command prints its usage and does nothing else when given `--help`, alone or after a subcommand | `npm test` | `tests/help.test.ts` `every command prints its usage and exits 0, alone and after a subcommand`<br>`tests/help.test.ts` `--help runs no step, makes no clone and changes no file` |
| The commands table has a row for every `npm` command the feature map lists, each saying what it does in at most 25 words, and the detail is in the command's usage text | `npm test` | `tests/committed-docs.test.ts` `the root AGENTS.md commands table has a row for every npm command the feature map lists`<br>`tests/committed-docs.test.ts` `each row of the root AGENTS.md commands table says what it does in at most 25 words`<br>`tests/help.test.ts` `usage holds the detail the root AGENTS.md commands table leaves out` |
| `mutate`, `specs pinned` and `evals run` make a full run only with `--all`, and print their usage and exit 2 when given no scope, or a narrower one as well | `npm test` | `tests/mutate.test.ts` `with neither --base nor --all, or with both, prints its usage, exits 2 and makes no clone`<br>`tests/specs-pinned.test.ts` `with neither a ledger nor --all, or with both, prints its usage, exits 2 and makes no clone`<br>`tests/evals.test.ts` `with no scope prints its usage and exits 2, as with --all and another scope or a bad option` |
| A test makes a temporary folder only with `makeTempFolder` | `npm test` | `tests/temp-folder.test.ts` `no test file but the helper makes a temporary folder directly`<br>`tests/temp-folder.test.ts` `names each test file that makes a temporary folder directly, and says to use the helper` |
| The plugin validates with no errors or warnings | `npm run check:plugin` | `tests/toolchain.test.ts` `fails on a plugin with only a warning` |
| No top-level `bin/` in the plugin | `npm run check:plugin` | `tests/toolchain.test.ts` `fails on a plugin with a top-level bin folder` |
| Bump the plugin's `version` in any PR that changes shipped content | `npm run history -- check` | `tests/history-check.test.ts` `changing, adding or deleting shipped content without raising the version is a finding`<br>`tests/history-check.test.ts` `lowering the version, or leaving one that can't be read, is a finding`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Nothing `check`, CI or the repo's hooks run needs pstack | `npm test` | `tests/committed-docs.test.ts` `nothing check, CI or the repo's hooks run needs pstack` |
| Keep the mutation score of the whole scope at or above its floor | `npm run mutate -- --all` | `tests/mutate.test.ts` `covers the whole scope, and exits 1 when the score is below the floor`<br>`tests/weekly-workflow.test.ts` `the mutate job covers the whole scope on Node 24, and uploads its report even when it fails` |
| The weekly workflow runs `mutate` and `specs pinned` with `--all`, and runs on no pull request or push | `npm test` | `tests/weekly-workflow.test.ts` `runs once a week and by hand, and on no pull request or push`<br>`tests/weekly-workflow.test.ts` `has one job for mutate and one for specs pinned, and neither waits for the other`<br>`tests/weekly-workflow.test.ts` `the mutate job covers the whole scope on Node 24, and uploads its report even when it fails`<br>`tests/weekly-workflow.test.ts` `the pinned job covers every ledger on Node 24, and uploads its report even when it fails` |
| Pin every action a workflow uses to a full 40-character commit SHA, with its tag in a trailing comment | `npm test` | `tests/workflow-pins.test.ts` `every uses: in the repo's workflows is pinned to a full commit SHA, with its tag in a trailing comment`<br>`tests/workflow-pins.test.ts` `names the file and line of each uses: pinned to a tag or a short SHA, or with no tag in a trailing comment` |
| Don't end a turn with `npm run check` red while the tree is dirty or unpushed | `check hook stop`, a `Stop` hook | `tests/check-stop-hook.test.ts` `blocks a red check on a tree with an uncommitted change`<br>`tests/check-stop-hook.test.ts` `blocks a red check on a clean tree with commits ahead of its upstream` |
| Don't push with `npm run check` red | `.githooks/pre-push` | `tests/pre-push.test.ts` `aborts the push while npm run check fails` |
| Never push with `--no-verify` or `-c core.hooksPath=…` | `check hook push`, a `PreToolUse` hook | `tests/check-push-hook.test.ts` `refuses a push with --no-verify in any position`<br>`tests/check-push-hook.test.ts` `refuses git -c core.hooksPath=… push, whatever the case of the setting's name` |
| Merge a PR only when CI is green on its head commit | `Default branch`, the ruleset requiring `check (22.18)` and `check (24)` | [The wizard's run, read back from GitHub](https://github.com/rehbeinjarrod/scorpion/issues/326#issuecomment-7553607271) |

## Docs

From the root [AGENTS.md](../../AGENTS.md).

| Rule | Enforcer | Test |
|---|---|---|
| Link with Markdown links, never wikilinks | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a wikilink to a committed doc: plain, with an alias, with a heading and as an embed` |
| A relative link reaches a file git tracks, and its anchor a heading in it | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a missing file and a missing heading anchor as JSON findings, and exits 1`<br>`tests/docs-check.test.ts` `reports an anchor Obsidian doesn't resolve to the same heading` |
| Committed docs link only to committed files and external URLs | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a link to a git-ignored file, which clones don't have`<br>`tests/docs-check.test.ts` `reports a link to an untracked file or a folder holding only those, until it is staged` |
| Name docs in kebab-case | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a doc whose file name isn't kebab-case, and exits 1` |
| Write `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `README.md` and `SKILL.md` in exactly that case | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a fixed name in any other case, naming the right one` |
| Open every doc with front matter carrying `type`, `status`, `date` and `tags` | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a doc that breaks the common schema once, naming each property at fault, and exits 1`<br>`tests/docs-check.test.ts` `reports a doc with no front matter` |
| Open a feature's file with the feature front matter: its entry points and the tests that pin it | `npm run docs -- check` | `tests/docs-check.test.ts` `passes a valid feature file, and reports one that breaks the feature schema` |
| List every entry point under exactly one feature | `npm test` | `tests/feature-map.test.ts` `an entry point in no feature fails, whatever its kind`<br>`tests/feature-map.test.ts` `a new subcommand fails until a feature lists it`<br>`tests/feature-map.test.ts` `an entry point in two features, or twice in one, fails`<br>`tests/feature-map.test.ts` `a command whose subcommands can't be read fails, so none can hide` |
| A feature's file names only entry points and tests that exist | `npm test` | `tests/feature-map.test.ts` `a file naming an entry point that doesn't exist fails`<br>`tests/feature-map.test.ts` `a file naming a test that doesn't exist fails` |
| A feature's file that names another feature's entry point links to that feature | `npm test` | `tests/feature-map.test.ts` `a file naming another feature's entry point fails until it links that feature` |
| A feature's file says what the user gets, how they use it and what they should see, under those headings | `npm test` | `tests/feature-map.test.ts` `a file without the three sections fails` |

## Architecture

From [docs/architecture/AGENTS.md](../architecture/AGENTS.md) and the `write-adr` skill it sends you to.

| Rule | Enforcer | Test |
|---|---|---|
| An accepted, rejected or superseded ADR is never renamed, deleted or edited, except for a link's target | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `a settled ADR can't be edited, but for a link's target`<br>`tests/history-check.test.ts` `a settled ADR can't be renamed, but a proposed one can`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Superseding an ADR changes only its `status` line | `npm run history -- check` | `tests/history-check.test.ts` `superseding an ADR may change nothing but its status line`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Every ADR names its spec, by issue URL or landed path | `npm run docs -- check` | `tests/doc-front-matter.test.ts` `rejects an ADR without a spec`<br>`tests/doc-front-matter.test.ts` `rejects a spec that is neither an issue URL nor a spec path`<br>`tests/docs-check.test.ts` `reports an ADR that breaks the ADR schema` |
| An ADR's landed spec path reaches a file git tracks | `npm run docs -- check` | `tests/docs-check.test.ts` `reports an ADR naming a landed spec that doesn't exist`<br>`tests/docs-check.test.ts` `reports an ADR naming an untracked landed spec, until it is staged` |
| An accepted or superseded ADR names its landed spec, not the issue | `npm run docs -- check` | `tests/doc-front-matter.test.ts` `rejects an accepted or superseded ADR that still names its spec's issue`<br>`tests/docs-check.test.ts` `reports an ADR that breaks the ADR schema` |
| A new ADR starts as `proposed` | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Accepting an ADR changes only its `status` and `spec` lines | `npm run history -- check` | `tests/history-check.test.ts` `accepting an ADR may change nothing but its status and spec lines`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| An ADR is rejected only while it is proposed, and an accepted one dropped only by superseding it | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |

## Requirements

From the `write-requirement` skill that [docs/requirements/AGENTS.md](../requirements/AGENTS.md) sends you to.

| Rule | Enforcer | Test |
|---|---|---|
| Open a requirement with the requirement front matter, and a business rule with the business-rule front matter, which has no classification | `npm run docs -- check` | `tests/docs-check.test.ts` `passes a valid requirement and business rule, each with every optional field, and leaves out the rules file`<br>`tests/docs-check.test.ts` `reports a requirement that breaks the requirement schema, naming each property at fault`<br>`tests/docs-check.test.ts` `reports a business rule that breaks the business-rule schema, or carries a classification` |
| A requirement has a `category` exactly when at `solution` or `transition` level, and a `quality` exactly when non-functional | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a solution or transition requirement with no category, and a business or stakeholder one with one`<br>`tests/docs-check.test.ts` `reports a non-functional requirement with no quality, and any other with one` |
| A requirement or business rule has `superseded-by` exactly when it is superseded | `npm run docs -- check` | `tests/docs-check.test.ts` `reports superseded-by on a record that isn't superseded, and a superseded record without it` |
| Name a requirement or business rule `NNNN-<slug>.md`, with `REQ-NNNN` or `BR-NNNN` as its `id` | `npm run docs -- check` | `tests/docs-check.test.ts` `reports an id that doesn't match its file's number or kind, and a record whose file has no number` |
| A requirement's `derives-from` links to requirements or ADRs, its `depends-on` to requirements and its `rules` to business rules, and every link in a requirement's or business rule's front matter, a business rule's `source` included, reaches a file git tracks | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a derives-from, depends-on or rules link to the wrong kind of record`<br>`tests/docs-check.test.ts` `reports a link field naming a record that git doesn't track` |
| A record's `superseded-by` names another record of the same kind | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a superseded-by to a different kind of record or to itself` |
| A requirement's `depends-on` forms no cycle | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a cycle in depends-on, including a requirement that depends on itself` |
| A constraint names its source: a business rule in `rules` or an ADR in `derives-from` | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a constraint with neither a business rule in rules nor an ADR in derives-from` |
| A new requirement or business rule starts as `draft`, and a settled one is never renamed or deleted | `npm run history -- check` | `tests/history-check.test.ts` `only the record moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `a settled record can't be renamed, but a draft can`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| A draft requirement or business rule changes freely, and may be deleted or retired | `npm run history -- check` | `tests/history-check.test.ts` `a draft record may be edited as it stays a draft, is retired or is deleted`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Approving a requirement or business rule changes only its `status` | `npm run history -- check` | `tests/history-check.test.ts` `approving a draft record may change nothing but its status line`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| An approved requirement changes only its `priority`, `category`, `quality` and `depends-on`, and link targets; an approved business rule only link targets | `npm run history -- check` | `tests/history-check.test.ts` `an approved requirement may change its priority, category, quality and depends-on, and its links' targets`<br>`tests/history-check.test.ts` `an approved requirement may change nothing else`<br>`tests/history-check.test.ts` `an approved business rule may change only its links' targets`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Superseding an approved record changes only its `status` and adds `superseded-by`; retiring one changes only its `status` | `npm run history -- check` | `tests/history-check.test.ts` `superseding an approved record may change its status line and add superseded-by, and nothing else`<br>`tests/history-check.test.ts` `retiring an approved record may change nothing but its status line`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| A superseded or retired record changes only link targets | `npm run history -- check` | `tests/history-check.test.ts` `a superseded or retired record can't be edited, but for a link's target`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| A requirement or business rule never names a spec, landed or in its issue, in front matter or body | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a requirement or business rule linking to a landed spec or a spec's issue, in front matter or body`<br>`tests/docs-check.test.ts` `reports a spec link in the body of a record that breaks its schema` |

## Specs

From [docs/specs/AGENTS.md](../specs/AGENTS.md). `npm run specs -- pinned` is not a step of `npm run check`: run it yourself.

| Rule | Enforcer | Test |
|---|---|---|
| A landed spec never changes, except for a link's target, a `requirements:` list that only grows, a `Supersedes` section that grows only by lines matching a `supersededBy` at the merge base, and deleting the sentence "It names no requirements." | `npm run history -- check` | `tests/history-check.test.ts` `editing a landed spec is a finding`<br>`tests/history-check.test.ts` `a landed spec may gain a Supersedes section, or lines in one, that match a supersededBy at the merge base`<br>`tests/history-check.test.ts` `a Supersedes line that matches no supersededBy at the merge base is a finding`<br>`tests/history-check.test.ts` `a supersededBy added on the branch doesn't let a landed spec claim it`<br>`tests/history-check.test.ts` `a Supersedes section may only grow by whole lines, where it is`<br>`tests/history-check.test.ts` `a landed spec may gain requirements and delete the sentence saying it names none`<br>`tests/history-check.test.ts` `a landed spec's requirements list may only grow`<br>`tests/history-check.test.ts` `any other change to a landed spec gaining requirements is a finding`<br>`tests/history-check.test.ts` `deleting or renaming a landed spec is a finding`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Name a landed spec after its title in kebab-case, with no number | `npm run specs -- check` | `tests/specs-check.test.ts` `a landed spec not named in kebab-case after its title is a finding` |
| Open a landed spec with the spec front matter | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a landed spec that breaks the spec schema` |
| A landed spec names at least one requirement: its `requirements:` lists at least one relative link, each reaching a requirement git tracks | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a landed spec naming no requirements, an empty list, or a link that isn't relative`<br>`tests/docs-check.test.ts` `reports a landed spec whose requirements link to anything but a requirement git tracks`<br>`tests/doc-front-matter.test.ts` `rejects a landed spec with no requirements, an empty list, or a link that isn't a relative path to a Markdown file` |
| A requirement's front matter has no field naming the specs that slice it | `npm test` | `tests/doc-front-matter.test.ts` `a requirement whose front matter names its specs is caught`<br>`tests/doc-front-matter.test.ts` `neither the requirement template nor any requirement names its specs` |
| A closure PR changes nothing outside `docs/specs/` and `docs/architecture/decisions/` | `npm run specs -- closure` | `tests/specs-closure.test.ts` `reports a changed requirement, a research-wiki file and a source file`<br>`tests/specs-closure.test.ts` `runs specs closure against origin/main only on a close-spec- branch, with full history` |
| Every landed spec has a story ledger beside it, named after it | `npm run specs -- check` | `tests/specs-check.test.ts` `a landed spec with no ledger beside it is a finding`<br>`tests/specs-check.test.ts` `a ledger not named after the landed spec carrying its issue is a finding` |
| A ledger matches its schema | `npm run specs -- check` | `tests/specs-check.test.ts` `a ledger that breaks the schema is a finding and exits 1` |
| An `eval-only` row's `evalCase` names only eval cases tagged with its spec and story, and every case with a story tag is named by its row | `npm test` | `tests/eval-coverage.test.ts` `a row naming a folder that isn't an eval case is a gap`<br>`tests/eval-coverage.test.ts` `a row's case that lacks its spec or story tag is a gap`<br>`tests/eval-coverage.test.ts` `a tagged case its row doesn't name, or whose story or spec doesn't exist, is a gap` |
| Every `eval-only` row of a spec that lands after Eval layer names an eval case | `npm test` | `tests/eval-coverage.test.ts` `an eval-only row with no case is a gap only for a spec that lands after Eval layer` |
| Each test a ledger names exists | `npm run specs -- check` | `tests/specs-check.test.ts` `a named test whose file is missing is a finding`<br>`tests/specs-check.test.ts` `a named test whose title isn't a test( or it( title in its file is a finding` |
| A landed spec's ledger has a row for each story, and none for a story it lacks | `npm run specs -- check` | `tests/specs-check.test.ts` `a landed spec story with no row is a finding`<br>`tests/specs-check.test.ts` `a row naming a story number the landed spec doesn't have is a finding` |
| A row that names tests has mutations, and no other row does | `npm run specs -- check` | `tests/specs-check.test.ts` `a row that names tests and has no mutations breaks the schema`<br>`tests/specs-check.test.ts` `mutations on a row that names no tests, or malformed ones, break the schema` |
| A superseded row's `supersededBy` names a GitHub issue URL and a story, and the row names no tests and has no mutation or eval case | `npm run specs -- check` | `tests/specs-check.test.ts` `a supersededBy that isn't a GitHub issue URL breaks the schema`<br>`tests/specs-check.test.ts` `a supersededBy that is only a URL, or lacks a story, or has a bad story, part or key, breaks the schema`<br>`tests/specs-check.test.ts` `a superseded row that names tests or has a mutation or eval case breaks the schema` |
| A superseded row's `supersededBy` names a landed spec's ledger, and a story and part that ledger has a row for | `npm run specs -- check` | `tests/specs-check.test.ts` `a supersededBy naming a spec with no landed ledger is a finding`<br>`tests/specs-check.test.ts` `a supersededBy naming a story or part the successor's ledger has no row for is a finding` |
| Each line of a landed spec's `Supersedes` section reads `- [<spec title>](<issue URL>) story <n>[, part <x>]: by story <m>[, part <y>]`, names a story or part of a landed ledger, by a story or part of the spec's own, and that row's `supersededBy` names it back | `npm run specs -- check` | `tests/specs-check.test.ts` `a line and the supersededBy naming it back have no findings`<br>`tests/specs-check.test.ts` `a line whose row has no supersededBy, or one naming another story, is a finding`<br>`tests/specs-check.test.ts` `a line whose by story or part isn't the spec's own is a finding`<br>`tests/specs-check.test.ts` `a line naming a spec with no landed ledger, or a story or part its ledger has no row for, is a finding`<br>`tests/specs-check.test.ts` `a line that doesn't read link, story and by story, in that form, is a finding`<br>`tests/specs-check.test.ts` `only a plain level-two Supersedes heading after the stories is the section` |
| A superseded row's `supersededBy` is listed in the `Supersedes` section of the spec it names | `npm run specs -- check` | `tests/specs-check.test.ts` `a supersededBy that the spec it names doesn't list is a finding`<br>`tests/specs-check.test.ts` `the repo's own specs folder has no findings` |
| A mutation's text appears exactly once in its file | `npm run specs -- check` | `tests/specs-check.test.ts` `a mutation whose text doesn't appear exactly once in its file is a finding` |
| A row's named tests catch each of its mutations, and each test at least one | `npm run specs -- pinned` | `tests/specs-pinned.test.ts` `a mutation none of the row's named tests catches is a finding`<br>`tests/specs-pinned.test.ts` `a named test that catches none of the row's mutations is a finding` |
| Label each part of a split story, with no label twice | `npm run specs -- check` | `tests/specs-check.test.ts` `a split story mixing labelled and unlabelled rows is a finding`<br>`tests/specs-check.test.ts` `a split story repeating a part label is a finding` |

## Research wiki

From [docs/research/AGENTS.md](../research/AGENTS.md). `npm run wiki -- lint` is not a step of `npm run check`, since the wiki is local only: run it yourself.

### Sources

| Rule | Enforcer | Test |
|---|---|---|
| A source's front matter matches the source schema | `npm run wiki -- lint` | `tests/wiki-lint.test.ts` `a source with invalid front matter is reported and the exit is non-zero` |
| Never change a captured source | `wiki hook guard`, a `PreToolUse` hook | `tests/wiki-hook.test.ts` `denies an edit to a captured source` |
| Never change an attachment | `wiki hook guard`, a `PreToolUse` hook | `tests/wiki-hook.test.ts` `denies a write over a source that exists, attachments included`<br>`tests/wiki-hook.test.ts` `denies a write over an attachment while its source is uncaptured` |
| Capture gives a source front matter, a line under "Sources awaiting ingest" and a `source` log entry | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a source missing front matter, its queue line or its log entry is a job for capture` |
| Ingest every captured source: a page lists it in `raw`, or a Skipped bullet names it | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a captured source that no page cites and no log entry skips is reported` |

### Pages and filing

| Rule | Enforcer | Test |
|---|---|---|
| A page's front matter matches the page schema | `npm run wiki -- lint` | `tests/wiki-lint.test.ts` `a page with invalid front matter is reported and the exit is non-zero`<br>`tests/wiki-lint.test.ts` `a page with no front matter is reported` |
| Every page but an `answer` lists at least one source in `raw` | `npm run wiki -- lint` | `tests/wiki-lint.test.ts` `only an answer page may list no raw sources` |
| Each path in `raw` reaches a source | `npm run wiki -- lint` | `tests/wiki-grounding.test.ts` `reports a cited source that isn't there` |
| A project has an `objective`, and an archived page an `archived` date | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a project with no objective and an archived page with no archive date are reported` |
| An `objective` is one fixed link to a spec's issue, a requirement, an ADR or a landed spec | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `an objective that is progress prose or another non-link is reported` |
| An archived page changes only by a "See newer" line, or a move repointing a link | `wiki hook guard`, a `PreToolUse` hook | `tests/wiki-hook.test.ts` `denies an Edit to an archived page's findings`<br>`tests/wiki-hook.test.ts` `denies an Edit to an archived page's front matter`<br>`tests/wiki-hook.test.ts` `denies a Write that adds a See newer line and changes anything else`<br>`tests/wiki-hook.test.ts` `the guard runs before Edit and Write on an archived page` |

### Links, index and log

| Rule | Enforcer | Test |
|---|---|---|
| Relative links in pages, the index and the log reach a file | `npm run wiki -- lint` | `tests/wiki-links.test.ts` `a link to a missing file is reported with its line, and the exit is non-zero` |
| An anchor works on GitHub and in Obsidian | `npm run wiki -- lint` | `tests/wiki-links.test.ts` `an anchor with no matching heading is reported`<br>`tests/wiki-links.test.ts` `an anchor Obsidian can't resolve to the same heading is reported` |
| Committed docs never link into the wiki, apart from its rules file | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a link to a git-ignored file, which clones don't have` |
| Every page has an index line | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a page linked only from another page is not an orphan, but is missing from the index`<br>`tests/wiki-structure.test.ts` `a page with no inbound links that is missing from the index is reported as an orphan` |
| Every index line points to a page that exists | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `an index line that points to a missing page is reported once, with its line` |
| A log heading reads `## [YYYY-MM-DD] <operation> \| <Title>`, with a known operation | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `headings in another format or with an unknown operation are reported` |

### Operations

| Rule | Enforcer | Test |
|---|---|---|
| Every number, date and quotation in a page's prose appears word for word in the prose of a source its `raw` lists, except on an `answer` page | `npm run wiki -- lint` | `tests/wiki-grounding.test.ts` `reports a number that appears in none of the page's sources`<br>`tests/wiki-grounding.test.ts` `reports a date that appears in none of the page's sources`<br>`tests/wiki-grounding.test.ts` `reports a quotation that appears in none of the page's sources` |
| A promoted ADR starts as `proposed` | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
