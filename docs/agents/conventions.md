---
type: agent-guide
status: accepted
date: 2026-12-08
tags: [agents]
---

# Conventions

Every rule in the root [AGENTS.md](../../AGENTS.md) and in the rules files for [architecture](../architecture/AGENTS.md), [specs](../specs/AGENTS.md) and the [research wiki](../research/AGENTS.md), with the **enforcer** that holds it (see [CONTEXT.md](../../CONTEXT.md)). The rules files say each rule in full; this table says what holds it.

- **Enforcer**: the one check that fails when the rule is broken, named in code: a `tsc` option, a Biome rule, a script, a hook or a GitHub setting. `judgement` means nothing checks it, so you must.
- **Test**: the test that proves the enforcer fails on a violation, as its file and its title, each in code. Separate several with `<br>`. A GitHub setting, which no test reaches, links instead to the comment on one of this repo's issues that shows it read back from GitHub. A judgement row names none.

[tests/conventions.test.ts](../../tests/conventions.test.ts) fails when a row names neither an enforcer nor `judgement`, when a row with an enforcer names neither a test nor a link to a comment on one of this repo's issues, or when a named test doesn't exist. Whether every rule is listed is itself a judgement, held by code review.

## Repo and code

From the root [AGENTS.md](../../AGENTS.md). `npm run mutate` is not a step of `npm run check`, and holds its floor only with `--all`: the weekly workflow runs it that way, and you run it with a base.

| Rule | Enforcer | Test |
|---|---|---|
| Before changing an output, read the inputs it traces to | judgement | |
| Read a folder's rules file before writing there: `docs/research/`, `docs/specs/` or `docs/architecture/` | judgement | |
| File guides by Diátaxis: `tutorials/`, `how-to/`, `reference/` or `explanation/` | judgement | |
| Never edit `schemas/` by hand: change `src/schemas/` and build | `npm run check:generated` | `tests/toolchain.test.ts` `fails when a committed schema differs from the one generated from Zod` |
| Commit the plugin's bundles in `plugin/dist/` as a fresh build gives them | `npm run check:generated` | `tests/toolchain.test.ts` `fails when a committed bundle differs from a fresh build` |
| Commit the plugin's licence copy and third-party notices as a fresh build gives them | `npm run check:generated` | `tests/toolchain.test.ts` `fails when the plugin's licence copy differs from a fresh build`<br>`tests/toolchain.test.ts` `fails when the notices file differs from a fresh build` |
| The plugin's licence is a copy of the root `LICENSE`, and its notices name every third-party package its bundles include | `npm test` | `tests/plugin.test.ts` `the plugin's licence is a copy of the root LICENSE`<br>`tests/plugin.test.ts` `the notices name every third-party package the bundles include` |
| The repo and plugin are Apache-2.0: the full text in a root `LICENSE`, no `NOTICE`, and `Apache-2.0` in `package.json`, which stays private, and `plugin.json` | `npm test` | `tests/licence.test.ts` `LICENSE is the Apache-2.0 text and there is no NOTICE`<br>`tests/licence.test.ts` `package.json is Apache-2.0 and private`<br>`tests/licence.test.ts` `plugin.json is Apache-2.0`<br>`tests/licence.test.ts` `names each licence problem and says how to fix it` |
| Write erasable syntax only: no `enum`, runtime `namespace` or parameter properties | `tsc` `erasableSyntaxOnly` | `tests/code-conventions.test.ts` `fails on an enum, which lint leaves to it`<br>`tests/code-conventions.test.ts` `fails on a runtime namespace, which lint leaves to it`<br>`tests/code-conventions.test.ts` `fails on a parameter property, which lint leaves to it` |
| No `paths` aliases | judgement | |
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
| Raise the coverage floors by hand | judgement | |
| Every command prints its usage and does nothing else when given `--help`, alone or after a subcommand | `npm test` | `tests/help.test.ts` `every command prints its usage and exits 0, alone and after a subcommand`<br>`tests/help.test.ts` `--help runs no step, makes no clone and changes no file` |
| The commands table has a row for every `npm` command the feature map lists, each saying what it does in at most 25 words, and the detail is in the command's usage text | `npm test` | `tests/committed-docs.test.ts` `the root AGENTS.md commands table has a row for every npm command the feature map lists`<br>`tests/committed-docs.test.ts` `each row of the root AGENTS.md commands table says what it does in at most 25 words`<br>`tests/help.test.ts` `usage holds the detail the root AGENTS.md commands table leaves out` |
| A command whose full run is costly makes that run only with `--all`, and prints its usage and exits 2 when given no scope | judgement | |
| `mutate` and `specs pinned` make a full run only with `--all`, and print their usage and exit 2 when given no scope, or a narrower one as well | `npm test` | `tests/mutate.test.ts` `with neither --base nor --all, or with both, prints its usage, exits 2 and makes no clone`<br>`tests/specs-pinned.test.ts` `with neither a ledger nor --all, or with both, prints its usage, exits 2 and makes no clone` |
| Tests drive a command's entry function against a temporary folder, and assert only on its output, exit code and the resulting files | judgement | |
| A test makes a temporary folder only with `makeTempFolder` | `npm test` | `tests/temp-folder.test.ts` `no test file but the helper makes a temporary folder directly`<br>`tests/temp-folder.test.ts` `names each test file that makes a temporary folder directly, and says to use the helper` |
| The plugin validates with no errors or warnings | `npm run check:plugin` | `tests/toolchain.test.ts` `fails on a plugin with only a warning` |
| No top-level `bin/` in the plugin | `npm run check:plugin` | `tests/toolchain.test.ts` `fails on a plugin with a top-level bin folder` |
| The plugin's hooks and skills call its bundles through `${CLAUDE_PLUGIN_ROOT}` | judgement | |
| Bump the plugin's `version` in any PR that changes shipped content | `npm run history -- check` | `tests/history-check.test.ts` `changing, adding or deleting shipped content without raising the version is a finding`<br>`tests/history-check.test.ts` `lowering the version, or leaving one that can't be read, is a finding`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Bump the plugin's `version` by a patch for fixes, and a minor for new or changed skills | judgement | |
| When a ticket changed code in `src/`, `scripts/` or `tests/`, spawn `pstack:comment-sicko` on its diff after acting on the code review and before `mutate`, and fix what it flags within the diff, with a test or type for behaviour only a deleted comment stated | judgement | |
| No comment in this repo defines a public API contract. Undo `comment-sicko`'s changes that aren't to comments, restore a comment only with proof of one of its own exceptions, and reject a flag only when it is factually wrong, with the reason in the final message | judgement | |
| Without pstack, say so in the final message and carry on | judgement | |
| Nothing `check`, CI or the repo's hooks run needs pstack | `npm test` | `tests/committed-docs.test.ts` `nothing check, CI or the repo's hooks run needs pstack` |
| When a ticket changed `src/` outside `src/schemas/`, run `npm run mutate -- --base origin/main` once, after acting on the code review and before finishing, and not again to check the answers to its survivors | judgement | |
| Kill each survivor, simplify the code or give a reason in the final message | judgement | |
| Keep the mutation score of the whole scope at or above its floor | `npm run mutate -- --all` | `tests/mutate.test.ts` `covers the whole scope, and exits 1 when the score is below the floor`<br>`tests/weekly-workflow.test.ts` `the mutate job covers the whole scope on Node 24, and uploads its report even when it fails` |
| Set the mutation floor from two runs with `--all` on one commit, taking the lower score rounded down, and raise it only by hand | judgement | |
| The weekly workflow runs `mutate` and `specs pinned` with `--all`, and runs on no pull request or push | `npm test` | `tests/weekly-workflow.test.ts` `runs once a week and by hand, and on no pull request or push`<br>`tests/weekly-workflow.test.ts` `has one job for mutate and one for specs pinned, and neither waits for the other`<br>`tests/weekly-workflow.test.ts` `the mutate job covers the whole scope on Node 24, and uploads its report even when it fails`<br>`tests/weekly-workflow.test.ts` `the pinned job covers every ledger on Node 24, and uploads its report even when it fails` |
| Pin every action a workflow uses to a full 40-character commit SHA, with its tag in a trailing comment | `npm test` | `tests/workflow-pins.test.ts` `every uses: in the repo's workflows is pinned to a full commit SHA, with its tag in a trailing comment`<br>`tests/workflow-pins.test.ts` `names the file and line of each uses: pinned to a tag or a short SHA, or with no tag in a trailing comment` |
| Don't end a turn with `npm run check` red while the tree is dirty or unpushed | `check hook stop`, a `Stop` hook | `tests/check-stop-hook.test.ts` `blocks a red check on a tree with an uncommitted change`<br>`tests/check-stop-hook.test.ts` `blocks a red check on a clean tree with commits ahead of its upstream` |
| Don't push with `npm run check` red | `.githooks/pre-push` | `tests/pre-push.test.ts` `aborts the push while npm run check fails` |
| Never push with `--no-verify` or `-c core.hooksPath=…` | `check hook push`, a `PreToolUse` hook | `tests/check-push-hook.test.ts` `refuses a push with --no-verify in any position`<br>`tests/check-push-hook.test.ts` `refuses git -c core.hooksPath=… push, whatever the case of the setting's name` |
| Merge a PR only when CI is green on its head commit | `Default branch`, the ruleset requiring `check (22.18)` and `check (24)` | [The wizard's run, read back from GitHub](https://github.com/rehbeinjarrod/scorpion/issues/326#issuecomment-7553607271) |
| When the operator corrects you, fix the mistake, add the rule here, and give it the strongest enforcer that works, with a test that proves it fails on a violation | judgement | |
| Give a lifecycle a transition table only when its status is one of a fixed set in a file, some move is forbidden, and a check can judge the move without knowing who approved it | judgement | |
| Keep issues in GitHub Issues, managed with `gh` | judgement | |
| Triage with the five default labels, each named after its role | judgement | |
| Keep one root `CONTEXT.md`, and ADRs in `docs/architecture/decisions/` | judgement | |

## Docs

From the root [AGENTS.md](../../AGENTS.md).

| Rule | Enforcer | Test |
|---|---|---|
| Everything docs-shaped goes under `docs/`, as plain Markdown | judgement | |
| Start a new research report, wiki page, requirement or ADR from its template in `docs/templates/docs/` | judgement | |
| Link with Markdown links, never wikilinks | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a wikilink to a committed doc: plain, with an alias, with a heading and as an embed` |
| Link with paths relative to the current file | judgement | |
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
| List an entry point that serves several features under its main one | judgement | |
| Keep research out of git, apart from the wiki's rules file and dashboard: never force past `.gitignore` | judgement | |
| Carry on from the committed docs when the research wiki is missing | judgement | |
| Search the research wiki by naming its path | judgement | |
| When a committed doc uses a research finding, restate it and cite its primary source | judgement | |

## Architecture

From [docs/architecture/AGENTS.md](../architecture/AGENTS.md).

| Rule | Enforcer | Test |
|---|---|---|
| A decision earns an ADR only when it is hard to reverse, surprising and a real trade-off | judgement | |
| Record a decision that fails a test as one line in the nearest `AGENTS.md`, or leave it to the config that shows it | judgement | |
| Validate ADRs with a verdict and a one-line reason on every test, and a proposed home for each fail; the operator decides on deleting, rejecting or superseding it | judgement | |
| Keep only the ADR sections with something non-obvious to say | judgement | |
| List a rejected option only with its reason for rejection | judgement | |
| Name an ADR `decisions/NNNN-kebab-title.md`, with the next unused number | judgement | |
| An accepted, rejected or superseded ADR is never renamed, deleted or edited, except for a link's target | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `a settled ADR can't be edited, but for a link's target`<br>`tests/history-check.test.ts` `a settled ADR can't be renamed, but a proposed one can`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Superseding an ADR changes only its `status` line | `npm run history -- check` | `tests/history-check.test.ts` `superseding an ADR may change nothing but its status line`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Every ADR names its spec, by issue URL or landed path | `npm run docs -- check` | `tests/doc-front-matter.test.ts` `rejects an ADR without a spec`<br>`tests/doc-front-matter.test.ts` `rejects a spec that is neither an issue URL nor a spec path`<br>`tests/docs-check.test.ts` `reports an ADR that breaks the ADR schema` |
| An ADR's landed spec path reaches a file git tracks | `npm run docs -- check` | `tests/docs-check.test.ts` `reports an ADR naming a landed spec that doesn't exist`<br>`tests/docs-check.test.ts` `reports an ADR naming an untracked landed spec, until it is staged` |
| An accepted or superseded ADR names its landed spec, not the issue | `npm run docs -- check` | `tests/doc-front-matter.test.ts` `rejects an accepted or superseded ADR that still names its spec's issue`<br>`tests/docs-check.test.ts` `reports an ADR that breaks the ADR schema` |
| An ADR that arises outside spec work names the spec that session produces | judgement | |
| A new ADR starts as `proposed` | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| An ADR stays `proposed` until its spec closes; an agent building the spec may amend it until then | judgement | |
| An ADR is accepted only in its spec's closure PR, by the operator's merge | judgement | |
| Accepting an ADR changes only its `status` and `spec` lines | `npm run history -- check` | `tests/history-check.test.ts` `accepting an ADR may change nothing but its status and spec lines`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| An ADR is rejected only while it is proposed, and an accepted one dropped only by superseding it | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Only the operator moves an ADR to `rejected`, and the next closure run leaves it out | judgement | |
| Use the glossary's terms, in ADRs, specs and the wiki | judgement | |
| Draw diagrams as Mermaid code blocks in Markdown files in `diagrams/` | judgement | |

## Specs

From [docs/specs/AGENTS.md](../specs/AGENTS.md). `npm run specs -- pinned` is not a step of `npm run check`: run it yourself.

| Rule | Enforcer | Test |
|---|---|---|
| Write a spec with the `to-spec` skill, and have the operator agree its test seams before labelling it `ready-for-agent` | judgement | |
| Write, refine and build a spec from its issue until its closure | judgement | |
| Land a spec as the issue's final text | judgement | |
| A landed spec never changes, except for a link's target | `npm run history -- check` | `tests/history-check.test.ts` `editing a landed spec is a finding`<br>`tests/history-check.test.ts` `deleting or renaming a landed spec is a finding`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| A later change to a landed spec's behaviour is a new spec with its own issue | judgement | |
| Name a landed spec after its title in kebab-case, with no number | `npm run specs -- check` | `tests/specs-check.test.ts` `a landed spec not named in kebab-case after its title is a finding` |
| Open a landed spec with the spec front matter | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a landed spec that breaks the spec schema` |
| A spec that covers less than a requirement, words it differently or names none is not a miss or a duplicate | judgement | |
| A requirement's front matter has no field naming the specs that slice it | `npm test` | `tests/doc-front-matter.test.ts` `a requirement whose front matter names its specs is caught`<br>`tests/doc-front-matter.test.ts` `neither the requirement template nor any requirement names its specs` |
| A requirement's text never tracks the specs that slice it | judgement | |
| The operator runs spec review, with the `spec-review` skill | judgement | |
| Review the whole spec, from its issue, against the code on `main`, with sub-issues and PRs only as pointers | judgement | |
| Run the conformance and coverage reviewers side by side with fresh context | judgement | |
| Conformance reports missing, partial, extra or wrong behaviour, quoting the spec line | judgement | |
| Coverage reports a story no deterministic test pins, even when the code works | judgement | |
| List eval-only stories, but don't raise them as findings until an evals framework exists | judgement | |
| A survivor is never a spec-review finding | judgement | |
| End each review in exactly one outcome: findings or a closure PR | judgement | |
| Open findings as `ready-for-agent` sub-issues, one per spec subsection and axis, split when too big for one session, each finding with its axis and spec line; then stop | judgement | |
| The first findings sub-issue carries the ledger, for its PR to commit | judgement | |
| Review again once the findings are fixed | judgement | |
| Only the operator waives a finding, by closing its sub-issue as "not planned" with a reason | judgement | |
| Skip a finding that is waived or that an open sub-issue carries, matching finding by finding | judgement | |
| Close an open closure PR when a later review has findings | judgement | |
| A clean review opens one closure PR, which lands the spec and its ledger and carries `Closes #N` | judgement | |
| The closure PR accepts each ADR whose `spec` names the issue and points it at the landed spec, in one edit | judgement | |
| A closure PR changes nothing outside `docs/specs/` and `docs/architecture/decisions/` | `npm run specs -- closure` | `tests/specs-closure.test.ts` `reports a changed requirement, a research-wiki file and a source file`<br>`tests/specs-closure.test.ts` `runs specs closure against origin/main only on a close-spec- branch, with full history` |
| Only the operator's merge accepts a closure | judgement | |
| To reject an ADR in a closure, the operator comments on the PR, and the next run redoes closure without accepting it | judgement | |
| Every landed spec has a story ledger beside it, named after it | `npm run specs -- check` | `tests/specs-check.test.ts` `a landed spec with no ledger beside it is a finding`<br>`tests/specs-check.test.ts` `a ledger not named after the landed spec carrying its issue is a finding` |
| A ledger matches its schema | `npm run specs -- check` | `tests/specs-check.test.ts` `a ledger that breaks the schema is a finding and exits 1` |
| Each test a ledger names exists | `npm run specs -- check` | `tests/specs-check.test.ts` `a named test whose file is missing is a finding`<br>`tests/specs-check.test.ts` `a named test whose title isn't a test( or it( title in its file is a finding` |
| A landed spec's ledger has a row for each story, and none for a story it lacks | `npm run specs -- check` | `tests/specs-check.test.ts` `a landed spec story with no row is a finding`<br>`tests/specs-check.test.ts` `a row naming a story number the landed spec doesn't have is a finding` |
| A row that names tests has mutations, and no other row does | `npm run specs -- check` | `tests/specs-check.test.ts` `a row that names tests and has no mutations breaks the schema`<br>`tests/specs-check.test.ts` `mutations on a row that names no tests, or malformed ones, break the schema` |
| A mutation's text appears exactly once in its file | `npm run specs -- check` | `tests/specs-check.test.ts` `a mutation whose text doesn't appear exactly once in its file is a finding` |
| A row's named tests catch each of its mutations, and each test at least one | `npm run specs -- pinned` | `tests/specs-pinned.test.ts` `a mutation none of the row's named tests catches is a finding`<br>`tests/specs-pinned.test.ts` `a named test that catches none of the row's mutations is a finding` |
| A mutation removes what `deletion` describes and no more; correct one that doesn't | judgement | |
| A fair mutation the named tests miss is a coverage finding: fix the test, not the mutation | judgement | |
| Drop a fair mutation the tests miss from the ledger only when the operator waives its finding | judgement | |
| The coverage reviewer writes the mutations with each row, and spec review runs `specs pinned` on the ledger before it ends as findings or clean | judgement | |
| Label each part of a split story, with no label twice | `npm run specs -- check` | `tests/specs-check.test.ts` `a split story mixing labelled and unlabelled rows is a finding`<br>`tests/specs-check.test.ts` `a split story repeating a part label is a finding` |
| The first spec review writes every ledger row, and later reviews and slices keep it current | judgement | |
| Class each story by the first clause that matches: `done`, `test`, `test`, `enforcer`, then `eval-only` | judgement | |
| Split a mixed story into parts, each classed on its own | judgement | |

## Research wiki

From [docs/research/AGENTS.md](../research/AGENTS.md). `npm run wiki -- lint` is not a step of `npm run check`, since the wiki is local only: run it yourself.

### Who works the wiki

| Rule | Enforcer | Test |
|---|---|---|
| Every wiki skill reads the wiki's rules first | judgement | |
| With no wiki in the checkout, stop and say so | judgement | |
| Say "project" only for the PARA category; scorpion is "the product" or "the repo" | judgement | |
| Only the operator starts review and promote | judgement | |
| Only the operator watches an ingest, accepts or rejects drafts, settles disputes, approves moves, agrees to file an answer or fix a lint finding, and promotes | judgement | |
| An agent asked for an operator's step says it isn't the operator and leaves the item open | judgement | |
| A step that knows an agent directs it doesn't ask | judgement | |
| No build step starts a wiki operation or updates a page to match the build's progress | judgement | |

### Sources

| Rule | Enforcer | Test |
|---|---|---|
| Name a source `raw/YYYY-MM-DD-kebab-title.md`, dated the day it was captured, with attachments in `raw/assets/` | judgement | |
| A source's front matter matches the source schema | `npm run wiki -- lint` | `tests/wiki-lint.test.ts` `a source with invalid front matter is reported and the exit is non-zero` |
| Never change a captured source | `wiki hook guard`, a `PreToolUse` hook | `tests/wiki-hook.test.ts` `denies an edit to a captured source` |
| Never change an attachment | `wiki hook guard`, a `PreToolUse` hook | `tests/wiki-hook.test.ts` `denies a write over a source that exists, attachments included`<br>`tests/wiki-hook.test.ts` `denies a write over an attachment while its source is uncaptured` |
| Until a source is captured, change only its front matter and file name, never its body | judgement | |
| Capture gives a source front matter, a line under "Sources awaiting ingest" and a `source` log entry | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a source missing front matter, its queue line or its log entry is a job for capture` |
| Ingest every captured source: a page lists it in `raw`, or a Skipped bullet names it | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a captured source that no page cites and no log entry skips is reported` |

### Pages and filing

| Rule | Enforcer | Test |
|---|---|---|
| A page's front matter matches the page schema | `npm run wiki -- lint` | `tests/wiki-lint.test.ts` `a page with invalid front matter is reported and the exit is non-zero`<br>`tests/wiki-lint.test.ts` `a page with no front matter is reported` |
| Every page but an `answer` lists at least one source in `raw` | `npm run wiki -- lint` | `tests/wiki-lint.test.ts` `only an answer page may list no raw sources` |
| Choose the page kind that fits what the page holds | judgement | |
| Every finding keeps its primary-source link | judgement | |
| Each path in `raw` reaches a source | `npm run wiki -- lint` | `tests/wiki-grounding.test.ts` `reports a cited source that isn't there` |
| Keep `raw` as plain paths, and link the same sources from the page's Sources section | judgement | |
| A project has a `goal`, and an archived page an `archived` date | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a project with no goal and an archived page with no archive date are reported` |
| A `goal` is one fixed link to a spec's issue, a requirement, an ADR or a landed spec | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a goal that is progress prose or another non-link is reported` |
| File a new page by asking in order: project, area, resource; otherwise list the material under Skipped | judgement | |
| Move a page only when the moves table says so, and never delete one to archive it | judgement | |
| An archived page changes only by a "See newer" line, or a move repointing a link | `wiki hook guard`, a `PreToolUse` hook | `tests/wiki-hook.test.ts` `denies an Edit to an archived page's findings`<br>`tests/wiki-hook.test.ts` `denies an Edit to an archived page's front matter`<br>`tests/wiki-hook.test.ts` `denies a Write that adds a See newer line and changes anything else`<br>`tests/wiki-hook.test.ts` `the guard runs before Edit and Write on an archived page` |
| Move pages with `npm run wiki -- move`, or make every one of its changes by hand where it can't be used | judgement | |

### Links, index and log

| Rule | Enforcer | Test |
|---|---|---|
| Relative links in pages, the index and the log reach a file | `npm run wiki -- lint` | `tests/wiki-links.test.ts` `a link to a missing file is reported with its line, and the exit is non-zero` |
| An anchor works on GitHub and in Obsidian | `npm run wiki -- lint` | `tests/wiki-links.test.ts` `an anchor with no matching heading is reported`<br>`tests/wiki-links.test.ts` `an anchor Obsidian can't resolve to the same heading is reported` |
| To link a heading of several words, link its file and name the heading in words | judgement | |
| Re-check Obsidian's `stripHeading` after it upgrades | judgement | |
| Link with Markdown links and relative paths in the wiki too | judgement | |
| Committed docs never link into the wiki, apart from its rules file | `npm run docs -- check` | `tests/docs-check.test.ts` `reports a link to a git-ignored file, which clones don't have` |
| Every page has an index line | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `a page linked only from another page is not an orphan, but is missing from the index`<br>`tests/wiki-structure.test.ts` `a page with no inbound links that is missing from the index is reported as an orphan` |
| Every index line points to a page that exists | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `an index line that points to a missing page is reported once, with its line` |
| List a page in its PARA folder's index section, with its link, a one-sentence summary and its kind | judgement | |
| Ingest takes a source's line out of the queue | judgement | |
| A log heading reads `## [YYYY-MM-DD] <operation> \| <Title>`, with a known operation | `npm run wiki -- lint` | `tests/wiki-structure.test.ts` `headings in another format or with an unknown operation are reported` |
| A log entry's body has the opening line and bullets its operation calls for | judgement | |
| List open findings under Open, only in `lint` entries, and never under Skipped | judgement | |
| Never edit or remove an earlier log entry, except to repoint a moved page's links or put a removed page's path in code | judgement | |

### Operations

| Rule | Enforcer | Test |
|---|---|---|
| Research output is a report: capture it, then ingest it | judgement | |
| A background research agent only captures; the session that started it ingests | judgement | |
| A clipping holds the page's own text, never a summary; when nobody can clip it, capture logs the URL and writes nothing to `raw/` | judgement | |
| Run one ingest at a time | judgement | |
| In a watched ingest, write nothing until the operator agrees to the takeaways | judgement | |
| An ingest is watched only when the operator asks; every other one writes drafts and waits for nobody | judgement | |
| Sort each source as new, an update, disputed or no new material | judgement | |
| Put every finding in a source on a page or under Skipped | judgement | |
| Update every related page, with links in both directions, and never overwrite a finding silently | judgement | |
| Update the index and log an `ingest` entry on each ingest | judgement | |
| Lint after an ingest, and fix what it finds on the pages touched | judgement | |
| Fix what the `lint` hook returns before moving on | judgement | |
| Answer a query from the index, then a search, then the pages, linking every page used | judgement | |
| Offer to file an answer that combines two or more pages, and file it only if the operator agrees | judgement | |
| Log a query only when it files a page or finds nothing | judgement | |
| Call a question research only when reading published sources can answer it; a spike, benchmark, test or eval run is build work | judgement | |
| Every number, date and quotation in a page's prose appears word for word in the prose of a source its `raw` lists, except on an `answer` page | `npm run wiki -- lint` | `tests/wiki-grounding.test.ts` `reports a number that appears in none of the page's sources`<br>`tests/wiki-grounding.test.ts` `reports a date that appears in none of the page's sources`<br>`tests/wiki-grounding.test.ts` `reports a quotation that appears in none of the page's sources` |
| A lint runs the script, then the judgement checks, and logs what was fixed and what is open | judgement | |
| Judgement checks and fixes by hand change pages only as the operator agrees; an agent-started lint fixes only what `--fix` fixes | judgement | |
| Review weekly, settling each draft and each Disputed line with the operator one at a time | judgement | |
| In review, propose archiving projects with no live goal and areas untouched for 90 days, and apply only the moves the operator approves | judgement | |
| Append the `review` log entry last | judgement | |
| Promote only a settled finding, not one on a draft or archived page or under a Disputed or Superseded line | judgement | |
| A promoted ADR passes the three ADR tests | judgement | |
| A promoted ADR starts as `proposed` | `npm run history -- check` | `tests/history-check.test.ts` `only the moves in the spec's table pass, of every pair of statuses, new and deleted included`<br>`tests/history-check.test.ts` `runs history check against origin/main on pull requests only, with full history` |
| Restate a promoted finding with its primary source, record the doc in `promoted-to`, offer to archive a project whose goal is met, and log a `promote` entry | judgement | |

### Drafts and disputes

| Rule | Enforcer | Test |
|---|---|---|
| An unwatched ingest sets `draft` on every page it writes or changes; a watched one writes `current` | judgement | |
| Accept a draft as `current`, or as `disputed` when it carries a Disputed line | judgement | |
| Rejecting a draft undoes its ingest on every page the log entry lists, and logs the source as skipped; a watched ingest is never undone this way | judgement | |
| When neither source plainly wins, keep the finding, add a dated Disputed line and set the page to `disputed` | judgement | |
| Settle a dispute by turning its line into a Superseded line or removing it, and return the page to `current` once none remains | judgement | |
| When a newer source plainly replaces a finding, keep it and add a dated Superseded line | judgement | |
| Set a page another one replaces to `superseded`, and link its replacement | judgement | |
| Capture removes a property Web Clipper left empty, and joins an `author` list into one string | judgement | |
