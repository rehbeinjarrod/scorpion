---
type: spec
status: built
date: 2026-12-07
issue: "https://github.com/rehbeinjarrod/scorpion/issues/161"
requirements:
  - ../requirements/0017-tests-demonstrably-notice-breakage.md
  - ../requirements/0025-results-are-reproducible-everywhere.md
  - ../requirements/0029-each-record-shape-is-defined-once-and-validated-everywhere.md
  - ../requirements/0032-the-product-ships-as-a-plugin-that-installs-and-updates-cleanly.md
  - ../requirements/0034-docs-and-the-wiki-read-the-same-in-obsidian-on-github-and-to-agents.md
tags: [spec, binding-check, docs-check, coverage]
---

# Widen

Slice 2 of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 2: write the widen spec issue](https://github.com/rehbeinjarrod/scorpion/issues/140), from the decisions in [Slice 2: what Widen adds to npm run check](https://github.com/rehbeinjarrod/scorpion/issues/138), refined by its grilling.

## Problem Statement

[Bind](https://github.com/rehbeinjarrod/scorpion/issues/137) made `npm run check` binding: it stops an agent's turn, a push and a merge. But what `check` covers is narrow, so much of the repo still passes without being checked:

- **The plugin isn't validated.** Nothing runs `claude plugin validate`. Run with `--strict`, it fails today because `plugin/.claude-plugin/plugin.json` has no `version` or `author`.
- **Most JSON isn't linted.** Biome checks only root `*.json`. Plugin, `.claude` and template JSON is never formatted or linted, and the Web Clipper template is tab-indented.
- **Committed docs aren't link-checked.** Only wiki lint checks links, inside the local-only research wiki. None of the relative links in committed docs (`AGENTS.md`, `CONTEXT.md`, ADRs, specs, guides, skills) are checked, and one in a repo skill is broken.
- **Most front matter isn't checked.** Only ADRs and landed specs are validated, by tests that read the repo in place. Agent guides and how-tos aren't checked at all.
- **Coverage isn't held.** Tests can lose coverage with nothing failing.
- **One #32 row waits on this slice.** #32 story 37b, the landed spec's front matter and title being correct, is `eval-only` until a front-matter check runs on every landed spec.

## Solution

Widen adds four checks to `npm run check`, so each binds wherever Bind binds: CI, the `Stop` hook and `.githooks/pre-push`.

1. **Strict plugin validation**: a new `check:plugin` step runs `claude plugin validate --strict plugin`, with the Claude Code CLI pinned as a devDependency.
2. **Biome over JSON**: the existing `lint` step covers every JSON file except Obsidian's settings and generated files.
3. **Links and front matter on every committed doc**: a new `docs check` step checks every relative link and heading anchor in every committed doc, and front matter on every doc under `docs/`.
4. **A coverage floor**: the existing `test` step fails when line, branch or function coverage of `src/**` and `scripts/**` drops below a fixed floor.

The repo is carried along: whatever the four checks turn up is fixed, `plugin.json` gains a pinned `version` with a written bump rule, and #32 37b moves to `enforcer`.

## User Stories

### Strict plugin validation

1. As the operator, I want a `check:plugin` step in `check` that runs `claude plugin validate --strict plugin`, so that a plugin warning fails like an error.
2. As the operator, I want the Claude Code CLI pinned to an exact version as a devDependency, so that `check:plugin` gives the same answer in CI, the `Stop` hook and `pre-push`, and is never skipped for a missing `claude` on PATH.
3. As the operator, I want `plugin.json` to carry `"version": "0.1.0"` and an `author` with a `name`, so that strict validation passes.
4. As an agent, I want a line in `AGENTS.md` telling me to bump `plugin.json`'s `version` in any PR that changes shipped content under `plugin/` (patch for fixes, minor for new or changed skills), so that installed users, who stay on the cached copy until `version` changes, get the change.
5. As the operator, I want `--profile directory` left out of `check:plugin`, so that findings that matter only once the repo goes public (LICENSE, README length, icon) don't fail `check` now.

### Biome over JSON

6. As the operator, I want Biome's file selection widened to every JSON file, so that plugin, `.claude` and template JSON is formatted and linted.
7. As the operator, I want `docs/.obsidian`, `schemas` and `plugin/dist` excluded from Biome, so that files Obsidian rewrites and generated files, which `check:generated` already guards, don't fail `lint`.
8. As the operator, I want the Web Clipper template reformatted to Biome's style, so that `lint` starts green.

### Links on every committed doc

9. As the operator, I want a `docs check` step in `check` that checks every relative link in every Markdown file git tracks, leaving out research-wiki content but keeping its rules file, so that a moved or renamed file breaks `check`.
10. As the operator, I want `docs check` to check every heading anchor in those links with the same heading matching the wiki uses, so that a renamed heading breaks `check`.
11. As the operator, I want `docs check` to report each finding as JSON and exit 1 when there are any, matching `wiki lint` and `specs check`, so that agents read its findings the same way.
12. As the operator, I want every broken link `docs check` finds on `main` fixed, including the one in a repo skill, so that `check` starts green.

### Front matter on every doc under docs/

13. As the operator, I want every doc under `docs/` to pass a common front-matter schema, `type` and `status` as non-empty strings, `date` as `YYYY-MM-DD` and `tags` as a non-empty list of strings, so that every doc opens the way `AGENTS.md` says.
14. As the operator, I want an ADR checked against the ADR schema and a landed spec against the spec schema instead of the common one, so that their stricter statuses and fields hold.
15. As the operator, I want `docs check` to report an ADR whose `spec` names a landed-spec path that doesn't exist, so that the check the tests run today keeps running.
16. As the operator, I want `AGENTS.md` rules files, `docs/templates/` and research-wiki content left out of the front-matter check, so that rules files without front matter, template placeholders and the wiki's own schemas aren't findings.

### Coverage floor

17. As the operator, I want the `test` step to measure coverage of `src/**` and `scripts/**` with Node's built-in coverage, so that coverage is measured with no new dependency.
18. As the operator, I want `test` to fail when lines drop below 97%, branches below 89% or functions below 98%, so that lost coverage breaks `check`.
19. As the operator, I want the same floor on Node 22.18 and 24, lowered once during the build if 22.18 measures lower, so that `check` gives the same answer on every CI Node.

### Carry the repo along

20. As the operator, I want whatever the four checks turn up on `main` fixed in this slice, so that `check` starts green.
21. As the operator, I want #32's ledger row 37b moved from `eval-only` to `enforcer`, pinned by the `docs check` landed-spec front-matter test and `specs check`'s file-name test, so that a malformed landed spec can't reach `main`.
22. As the operator, I want the other landed ledgers re-reviewed, moving any further row Widen's checks can pin and leaving the rest, so that only rows this slice can pin move.

### Rollout

23. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger, so that its stories are classified like every other spec's.

## Implementation Decisions

- **No requirement and no ADR.** Widen is tooling for building this repo, not product behaviour. Pinning `version` is cheap to reverse (deleting the field restores per-commit updates), so its bump rule is an `AGENTS.md` line, not an ADR.
- **`check`'s steps** become: typecheck, lint, test, `check:generated`, `check:plugin`, `specs check`, `docs check`. Still no wiki lint and no build.
- **Plugin.**
  - `package.json` gains `"check:plugin": "claude plugin validate --strict plugin"`, and `@anthropic-ai/claude-code` pinned exactly at `2.1.337` in `devDependencies`. The step runs the `node_modules/.bin/claude` the pin installs.
  - `plugin/.claude-plugin/plugin.json` gains `"version": "0.1.0"` and `"author": {"name": "Jarrod Rehbein"}`.
  - `AGENTS.md`'s Code section gains the bump rule from story 4.
  - The CLI's `postinstall` fetches a native binary. If `npm ci` on CI's Node 22.18 (npm 10.9.3) can't run it, the build reports that; no skip path is added.
- **Biome.** `biome.json`'s `files.includes` becomes `src/**`, `scripts/**`, `tests/**`, `**/*.json`, then `!docs/.obsidian`, `!schemas`, `!plugin/dist`, as bare folders, as Biome's `useBiomeIgnoreFolder` rule wants. Lockfiles are never checked by Biome. `docs/templates/docs/research-clipping-clipper.json` is reformatted; JSON whitespace doesn't change what Web Clipper imports.
- **Shared Markdown code.** The wiki's link, heading-anchor and front-matter parsing moves from `src/wiki/` into a new `src/markdown/` module that both `src/wiki/` and `src/docs/` import, so the always-run docs check doesn't depend on the local-only wiki feature. The move is mechanical, and the wiki tests guard it.
- **Docs check.** A new `src/docs/` library with an entry function `runDocs`, and a thin `scripts/docs.ts`; `package.json` gets `"docs": "node scripts/docs.ts"`, and `check` runs `docs check`. `check` lists files from git, so untracked and git-ignored files are never read.
  - **Links:** every Markdown file git tracks, except `docs/research/**` other than `docs/research/AGENTS.md`. Every relative link must resolve to a file, and every heading anchor to a heading in it, by the wiki's heading matching. External URLs aren't fetched.
  - **Front matter:** every tracked Markdown file under `docs/`, except files named `AGENTS.md`, `docs/templates/**` and `docs/research/**`. Files in `docs/architecture/decisions/` use the ADR schema; files in `docs/specs/` use the spec schema; the rest use a new common `doc` schema in `src/schemas/`, generating `schemas/doc.schema.json` like the others: `type` and `status` non-empty strings, `date` as `YYYY-MM-DD`, `tags` a non-empty string array, other keys allowed.
  - An ADR whose `spec` is a path must name a file that exists.
  - Findings are JSON, one per broken link or invalid file; exit 1 when there are any.
- **Tests that move.** The tests in `tests/doc-front-matter.test.ts` that read the repo's ADRs and landed specs in place are replaced by `runDocs` tests against a temporary folder. The repo's own docs are then covered by `docs check` in `check`. That file's schema unit tests, and the template and requirement tests, stay. Landed-spec file names stay covered by `specs check`.
- **Coverage.** The `test` script gains `--experimental-test-coverage`, `--test-coverage-include` for `src/**` and `scripts/**`, and `--test-coverage-lines=97`, `--test-coverage-branches=89`, `--test-coverage-functions=98`. It doesn't use `--test-coverage-include-all`, which only Node 24 has, so both Nodes count the same files. If Node 22.18 measures below a floor, the build lowers that floor to just under the 22.18 total and records the final numbers. Floors are raised by hand; there's no automatic ratchet.
- **Commands table.** `AGENTS.md` gains `npm run check:plugin` and `npm run docs -- check`, and `check`'s row lists its new steps.
- **Ledgers.** #32 37b → `enforcer`, with tests from the `runDocs` landed-spec front-matter tests and `specs check`'s file-name test. #32 8 stays waived to slice 5. The wiki link rows of #1 (15b, 16b, 24b) stay as they are: they concern the local-only wiki, which `check` doesn't run.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or committed text and config read in place.
- **Seam 1 (new): `runDocs` against a temporary git repo.** Links: passes on valid relative links and anchors; reports a missing file, a missing heading anchor, and a broken link in a root file and in a `SKILL.md`; ignores untracked files and research-wiki content, but checks `docs/research/AGENTS.md`. Front matter: one valid and one broken fixture each for the common, ADR and spec schemas; reports an ADR naming a missing landed-spec path; leaves out `AGENTS.md` files and `docs/templates/`. Exit 1 on findings, 0 on none. Prior art: `wiki-links.test.ts`, `specs-check.test.ts`.
- **Seam 2 (existing): the wiki tests.** They keep passing unchanged across the move to `src/markdown/`.
- **Seam 3 (existing): committed text and config read in place.** `check` running `check:plugin` and `docs check`; `check:plugin` running `validate --strict` with the CLI pinned exactly; `plugin.json`'s `version` and `author`; the bump rule in `AGENTS.md`; `biome.json`'s includes and exclusions; the `test` script's coverage flags and floors; the commands table. Prior art: `toolchain.test.ts`, `plugin.test.ts`, `check.test.ts`.
- **The checks themselves** run on the repo through `check`. The real CLI's verdict isn't unit-tested: `check:plugin` passing in CI is its evidence.

## Out of Scope

- `claude plugin validate --profile directory`, and the LICENSE, README and icon it wants: going public.
- An enforcer that `version` is bumped when `plugin/` changes: recorded on the map for later.
- `SKILL.md` front matter: `claude plugin validate` covers the plugin's skills, and evals cover repo skills.
- Wiki lint and build in `check`.
- An automatic coverage ratchet, and test strength: slice 4's mutation testing.
- Fetching external URLs.

## Further Notes

- Rollout order:
  1. Move the shared Markdown code into `src/markdown/`.
  2. `src/docs/` with `docs check` and its tests; the `doc` schema; replace the in-place front-matter tests.
  3. Biome over JSON.
  4. `check:plugin` with the pinned CLI, `plugin.json`'s fields and the bump rule.
  5. The coverage floor, measured on both CI Nodes.
  6. Add the steps to `check`; fix whatever they turn up; move the ledger rows; update the commands table.
  7. Spec review on this spec; its ledger lands with the next PR or its closure.
- The research behind it is pooled in the local wiki page `projects/widen.md`. Its findings, restated:
  - `--strict` turns warnings into exit 1, a missing `version` or `author` is a warning, and validation is static, needing no network or credentials ([manifest reference](https://code.claude.com/docs/en/plugins/manifest-reference), [CLI reference](https://code.claude.com/docs/en/plugins/cli-reference#plugin-validate)).
  - With `version` set, installed users stay on the cached copy until it changes ([plugin loading](https://code.claude.com/docs/en/plugins/loading#versions-and-updates)).
  - The CLI's npm package works only after its `postinstall` fetches a native binary ([setup](https://code.claude.com/docs/en/setup), [npm registry](https://www.npmjs.com/package/@anthropic-ai/claude-code)).
  - Biome wants bare-folder exclusions and never checks lockfiles ([Biome configuration](https://biomejs.dev/reference/configuration/), [useBiomeIgnoreFolder](https://biomejs.dev/linter/rules/use-biome-ignore-folder/)).
  - Off-the-shelf link checkers don't match Obsidian's headings, hence reusing the wiki's code ([remark-validate-links](https://github.com/remarkjs/remark-validate-links), [lychee](https://github.com/lycheeverse/lychee)).
  - Node 22.18 has the coverage include flags and thresholds, exiting 1 below one; `--test-coverage-include-all` is Node 24 only ([v22 CLI](https://nodejs.org/docs/latest-v22.x/api/cli.html), [v24 CLI](https://nodejs.org/docs/latest-v24.x/api/cli.html)).

