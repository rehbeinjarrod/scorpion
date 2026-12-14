---
type: spec
status: built
date: 2026-12-07
issue: "https://github.com/rehbeinjarrod/scorpion/issues/192"
requirements:
  - ../requirements/0014-red-work-cannot-move-on.md
  - ../requirements/0015-every-checkable-rule-has-one-tested-enforcer.md
  - ../requirements/0016-code-stays-modular-and-type-safe.md
  - ../requirements/0033-hooks-follow-the-hook-protocol-and-are-never-the-sole-enforcer.md
  - ../requirements/0034-docs-and-the-wiki-read-the-same-in-obsidian-on-github-and-to-agents.md
tags: [spec, conventions, lint, push-guard]
---

# Conventions as lint rules

Slice 3 of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 3: write the conventions spec issue](https://github.com/rehbeinjarrod/scorpion/issues/164), from the decisions in [Slice 3: which conventions become lint rules](https://github.com/rehbeinjarrod/scorpion/issues/162), refined by its grilling.

## Problem Statement

[Bind](https://github.com/rehbeinjarrod/scorpion/issues/137) made `npm run check` binding and [Widen](https://github.com/rehbeinjarrod/scorpion/issues/161) widened what it covers. But many of the repo's conventions are still only sentences in `AGENTS.md`, held by an agent remembering them:

- **Lint warnings pass.** `biome check .` exits 0 on a warning, so `any`, `!`, unused variables and a missing `import type` reach `main` unless someone notices.
- **Some code conventions have no enforcer.** `tsc` accepts `./x.js` for `x.ts`, which Node then fails to load. Nothing checks code file names, unsafe casts (19 in `src/` and `scripts/` today) or which folders may import each other.
- **Doc conventions have no enforcer.** Nothing fails on a doc that isn't named in kebab-case, or on a wikilink.
- **The push hook can be skipped.** `AGENTS.md` forbids `git push --no-verify`, but nothing stops an agent running it.
- **Nobody can see which rules are held.** No list says which rule has an enforcer and which is a judgement call, so a correction given to an agent tends to become one more sentence.

## Solution

Each convention gets **one enforcer**, the strongest that works, and a table pairs every rule with its enforcer.

1. **Code rules**: Biome holds the code conventions `tsc` doesn't, and `lint` fails on warnings.
2. **Module boundaries**: one Biome import rule covers every folder in `src/`, new ones included.
3. **Doc rules**: `docs check` also checks doc names and wikilinks.
4. **Push guard**: a Claude Code `PreToolUse` hook refuses a push that skips `pre-push`.
5. **Conventions table**: `docs/agents/conventions.md` lists every rule with its enforcer and the test that proves it, and `AGENTS.md` says how a correction becomes a rule.

The lint and doc rules run in steps `check` already has, so they bind wherever Bind binds. The repo is carried along: the 19 casts are fixed, and Bind 26b and PR-and-clean-up 23b move to `enforcer`.

## User Stories

### Code rules

1. As the operator, I want `lint` to fail on Biome warnings, so that `any`, `!`, unused variables and Biome's other default warnings can't reach `main`.
2. As the operator, I want a type imported without `import type` to fail `lint`, including a class used only as a type, inline `{ type T }` and a namespace import used only for types, so that the cases `tsc` passes are held too.
3. As the operator, I want a relative import without its real `.ts` extension to fail `lint`, `./x.js` for `x.ts` included, so that code that typechecks also loads in Node.
4. As the operator, I want every `as` cast except `as const` in `src/` and `scripts/` to fail `lint`, so that data is narrowed or parsed rather than asserted.
5. As the operator, I want casts in `tests/` left outside that rule, so that fixtures stay short.
6. As the operator, I want a code file not named in kebab-case to fail `lint`, so that file names stay predictable.
7. As the operator, I want `enum`, runtime `namespace` and parameter properties to keep failing `typecheck`, with no second rule in Biome, so that each convention has one enforcer.

### Module boundaries

8. As the operator, I want a file in `src/` to import only from its own folder, `src/schemas/`, `src/markdown/` and packages, so that command folders don't depend on each other, shared folders don't depend on command folders, and `src/` doesn't depend on `scripts/` or `plugin/dist/`.
9. As the operator, I want a new folder in `src/` held by the same rule without being listed anywhere, so that its boundary can't be forgotten.
10. As an agent, I want the import rule's message to name the fix, so that I move shared code to a shared folder instead of suppressing the rule.
11. As the operator, I want `console` in `src/` to fail `lint`, so that commands return their output rather than print it.

### Doc rules

12. As the operator, I want `docs check` to report a committed doc whose file name isn't kebab-case, so that links need no encoding.
13. As the operator, I want `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `README.md` and `SKILL.md` accepted in exactly that case, and any other casing of them reported, `agents.md` included, so that the tools that look for those names find them.
14. As the operator, I want `docs check` to report a wikilink whose target names an existing committed doc, so that links stay Markdown links, as ADR 0001 decided.
15. As the operator, I want text about wikilinks, whose target names no doc, to pass, so that ADR 0001 and the capture skill can mention them.

### Push guard

16. As the operator, I want a Claude Code hook to refuse an agent's `git push --no-verify`, so that `pre-push` runs on every ordinary push.
17. As the operator, I want it to refuse the abbreviations git accepts, `--no-verif` and `--no-veri`, so that a shortened flag isn't a way round.
18. As the operator, I want it to refuse `git -c core.hooksPath=… push`, so that pointing git at other hooks isn't a way round either.
19. As the operator, I want it to run on every Bash command, so that `git -C . push`, `timeout 30 git push`, an absolute path to git and a push inside a compound command are all seen.
20. As an agent, I want a commit message, PR body or heredoc that mentions the flag to pass, so that I can write about the rule.
21. As an agent, I want the refusal to tell me to fix what `check` reports and push normally, so that I know what to do next.
22. As an agent, I want a guard that crashes to let the command through, so that a mistake in the guard's own code doesn't block every Bash command, including the ones that fix it.
23. As an agent, I want the guard to work before `npm ci` has run, so that a fresh worktree isn't slowed or broken by it.
24. As the operator, I want the guard left out of the shipped plugin, so that it applies only to this repo.

### Conventions table

25. As an agent, I want `docs/agents/conventions.md` to list every rule in `AGENTS.md` and the rules files, each with its enforcer or "judgement", so that I can see what is held for me and what I must judge.
26. As the operator, I want each row with an enforcer to name the test that proves the enforcer fails on a violation, so that an enforcer that stops working is noticed.
27. As the operator, I want a test to fail when a row names neither an enforcer nor "judgement", when a row with an enforcer names no test, or when a named test doesn't exist, so that the table can't rot silently.
28. As an agent, I want the root `AGENTS.md` to link the table, so that I find it.
29. As the operator, I want `AGENTS.md` to say that when I correct an agent, it fixes the mistake, adds the rule to the table and gives it the strongest enforcer that works, so that a correction is made once.
30. As a reader, I want **Enforcer** in the glossary, so that the table, the ledgers and the specs use it the same way.

### Carry the repo along

31. As the operator, I want all 19 casts in `src/` and `scripts/` removed with no `biome-ignore` for that rule, so that the rule starts with no exceptions.
32. As the operator, I want hook input in the wiki's hooks parsed with a Zod schema, so that malformed input is caught rather than cast.
33. As an installed user, I want the plugin's version bumped to `0.1.1` with the rebuilt bundle, so that I get the changed code.
34. As the operator, I want Bind's ledger row 26b and PR-and-clean-up's 23b moved from `eval-only` to `enforcer`, pinned by the push guard's tests, so that the ledgers record that the rule is now held.
35. As the operator, I want the other landed ledgers re-reviewed, moving any further row these rules can pin and leaving the rest, so that only rows this slice can pin move.

### Rollout

36. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger, so that its stories are classified like every other spec's.

## Implementation Decisions

- **No requirement and no ADR.** This is tooling for building the repo, and each choice is a setting or small check that is cheap to reverse.
- **`check`'s steps don't change.** The code rules and boundaries join `lint`, and the doc rules join `docs check`.
- **`lint` script.** It becomes `biome check . --error-on-warnings`. The toolchain test that pins the script changes with it.
- **Biome rules**, for the pinned 2.6.10:
  - `useImportType` stays at its default, a warning, which the flag makes fail. `tsc`'s options stay as they are.
  - `useImportExtensions` at `error`, with no options.
  - `useFilenamingConvention` at `error` with `filenameCases: ["kebab-case"]`. By default it is info, which never fails, and it also accepts camelCase and snake_case.
  - `noUnsafeTypeAssertion` at `error`, in an override for `src/**` and `scripts/**`. It is a nursery rule, acceptable because Biome is pinned exactly: a rename can only break the PR that bumps it.
  - `noConsole` and `noRestrictedImports` at `error`, in one override for `src/**`.
  - When several overrides configure the same rule for a file, the last one's options replace the earlier ones whole. So `noRestrictedImports` is configured once only.
- **Biome's info-level defaults stay at info.** None is a written convention. Raising a whole group also turns on rules that aren't on by default, so each would have to be named.
- **The boundary is one allow-list for all of `src/`.** This pattern, from a trial on a copy of the repo, had no hits on today's code and caught a new command folder, imports between command folders, a shared folder importing a command folder, and `../../` paths into `src/` and `scripts/`:

  ```json
  { "group": ["../**", "!../schemas/**", "!../markdown/**"], "message": "…" }
  ```

  - The message says to move shared code into `src/markdown/` or `src/schemas/`.
  - Folders in `src/` stay one level deep: a file in a nested folder can't import `../` without changing the rule.
  - Patterns match the path as written, so contrived spellings such as `./../wiki/cli.ts` pass. `noConsole` likewise misses `const { log } = console` and an import of `node:console`. Code review holds those.
- **Casts.** Each is replaced by narrowing, a safe default or a schema parse. Annotating an `any` value, as in `const x: T = JSON.parse(…)`, isn't a fix: it passes the rule and checks nothing. Later code may use `biome-ignore` with a reason, which code review judges.
- **Plugin.** Some casts are in wiki code that ships in the plugin's bundle, so the bundle is rebuilt and `version` goes from `0.1.0` to `0.1.1`.
- **`docs check`** gains two findings, in its existing JSON form:
  - **Doc names** cover the file name, not its folders, of every committed doc. The five fixed names are compared without case, and any of them not in its exact case is a finding.
  - **Wikilinks** cover `[[target]]`, with an alias or a heading, and embeds. The target is matched against committed docs by file name or path, with or without `.md`. Code spans and code blocks are skipped.
- **Push guard.** A new mode of the check command, `check hook push`, run by a `PreToolUse` hook on `Bash` in the repo's Claude Code settings, with no `if` filter and no `onFailure`.
  - `runCheck` takes the hook's stdin as a new input. The guard uses only Node built-ins, and narrows the input by hand rather than with Zod.
  - It splits the command into simple commands and words, honouring quotes and skipping heredoc bodies. In each simple command it finds `git`, by name or by path, after any wrapper; reads git's global options; and looks for `push`.
  - It refuses when the push's options hold `--no-verify`, `--no-verif` or `--no-veri`, or when a global `-c` sets `core.hooksPath`, whose name git reads without case.
  - It refuses with JSON `permissionDecision: "deny"`, a reason, and exit 0. Otherwise it is silent with exit 0, including on input it can't read.
  - The test that the repo's settings run `check` on no event but `Stop` narrows to the modes that run the steps; `hook push` runs none.
- **Conventions table.** `docs/agents/conventions.md` is a Markdown table with three columns: the rule; its enforcer (a `tsc` option, Biome rule, script, hook or "judgement"); and the test that proves it, as a test file and title. A judgement row names no test.
  - It covers the root `AGENTS.md` and the rules files: the `AGENTS.md` in `docs/architecture/`, `docs/specs/` and `docs/research/`.
  - "Tests drive a command's entry function" is a judgement row, held by code review.
  - One test checks the table, reusing the code that reads test titles for `specs check`. There is no new command and no JSON file.
  - Prose an enforcer makes redundant stays until slice 5, including the `--no-verify` sentence.
- **Docs.** `AGENTS.md` gains the link to the table and the correction rule, and its commands table gains what `lint` and `docs check` now fail on, and the push guard.
- **Glossary.** `CONTEXT.md` gains:

  > **Enforcer**: The one check that holds a rule, so nobody has to remember it. A rule with no enforcer is a judgement call.
  > _Avoid_: guard, validator

- **pstack** is used from the operator's environment. Nothing from it is copied in, and nothing in `check` or CI needs it.
- **Ledgers.** Bind 26b and PR-and-clean-up 23b move to `enforcer`, clause 3. Bind 25b (merge only when CI is green) stays `eval-only`: required checks replace that rule when the repo goes public.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or committed text and config read in place.
- **Seam 1 (new): the real tool with the repo's own config, on a violating file in a temporary folder.** One test per rule held by Biome or `tsc`, each showing that the violation fails and names the rule. The `lint` cases use the repo's own `lint` script, so dropping `--error-on-warnings` fails them. Cases: a default warning; each of the three `import type` forms; a missing extension and `./x.js`; a cast in `src/` and in `scripts/`, with `as const` and a cast in `tests/` passing; a camelCase file name; erasable syntax through `tsc`; each boundary, including a folder that doesn't exist in the repo; `console` in `src/`. Prior art: the coverage tests in `toolchain.test.ts`, which run the repo's `test` script in a throwaway project.
- **Seam 2 (existing): `runCheck` with `hook push`, given the hook's JSON.** Refused: the flag and both abbreviations, in any position; `-c core.hooksPath=…`; `git -C . push`; `timeout 30 git push`; an absolute path to git; a push inside a compound command. Allowed: a plain push; `git push -n`; the flag in a quoted commit message, a PR body and a heredoc body; other commands; unreadable input. Prior art: `check-stop-hook.test.ts`, `wiki-hook.test.ts`.
- **Seam 3 (existing): `runDocs` against a temporary git repo.** A doc name that isn't kebab-case; each fixed name passing, and `agents.md` reported; a wikilink to an existing doc, plain, with an alias, with a heading and as an embed; a wikilink to no doc, and one in code, passing. Prior art: `docs-check.test.ts`.
- **Seam 4 (existing): committed text and config read in place.** The conventions table's rows and the tests they name; the link to it and the correction rule in `AGENTS.md`; the **Enforcer** glossary entry; the `PreToolUse` hook on `Bash` with no `if` and no `onFailure`, and none in the plugin; no `biome-ignore` for the cast rule in `src/` or `scripts/`; the plugin's version. Prior art: `committed-docs.test.ts`, `toolchain.test.ts`, `plugin.test.ts`.
- The existing wiki, specs and docs tests guard the cast fixes.

## Out of Scope

- Deleting prose that enforcers make redundant, and pruning comments: slice 5.
- Deliberately disguised pushes: `GIT_CONFIG_*` variables, aliases, `git send-pack`, `bash -c "…"`, and changing the hook's config or mode. Only CI binds whatever an agent does.
- The operator's own terminal: the guard sees only Claude Code's Bash commands.
- An enforcer for merging only when CI is green: going public, with required checks.
- The 16 casts in `tests/`.
- Folder names, and the names of files that are neither code nor docs.
- A check that the conventions table lists every rule: what counts as a rule is a judgement, held by code review.
- Enforcing the plugin `version` bump: recorded on the map for later.

## Further Notes

- Rollout order:
  1. Remove the 19 casts, with the hook-input schema, the rebuilt bundle and the version bump.
  2. The Biome rules, the boundary and `--error-on-warnings`, with their tests.
  3. Doc names and wikilinks in `docs check`.
  4. The push guard and its hook, and the two ledger rows.
  5. The conventions table and its test, the `AGENTS.md` changes and the glossary entry. It comes last because its rows name the tests from the earlier steps.
  6. Re-review the other landed ledgers.
  7. Spec review on this spec; its ledger lands with the next PR or its closure.
- The research behind it is pooled in the local wiki page `projects/conventions-as-lint-rules.md`. Its findings, restated:
  - `tsc` can resolve `./x.js` to `x.ts` ([modules reference](https://www.typescriptlang.org/docs/handbook/modules/reference.html#file-extension-substitution)), and `verbatimModuleSyntax` passes a class used only as a type ([verbatimModuleSyntax](https://www.typescriptlang.org/tsconfig/verbatimModuleSyntax.html); tested on TypeScript 7.0.2), which Biome's [useImportType](https://biomejs.dev/linter/rules/use-import-type/) reports.
  - Info-level findings pass even with `--error-on-warnings`, and nursery rules can change in any release ([Biome linter](https://biomejs.dev/linter/)).
  - The last matching override takes precedence ([Biome configuration](https://biomejs.dev/reference/configuration/)), and import patterns match the path as written ([noRestrictedImports](https://biomejs.dev/linter/rules/no-restricted-imports/); tested on Biome 2.6.10).
  - `git push --no-verify` skips `pre-push` ([git-push](https://git-scm.com/docs/git-push)), git accepts unique prefixes of long options ([gitcli](https://git-scm.com/docs/gitcli)), and `core.hooksPath` moves where git looks for hooks ([git-config](https://git-scm.com/docs/git-config#Documentation/git-config.txt-corehooksPath)).
  - A `PreToolUse` hook denies with JSON and exit 0, its `if` filter is best-effort, and a crashed hook lets the command run unless it sets `onFailure: "block"` ([hooks](https://code.claude.com/docs/en/hooks)).
  - Starting Node on each Bash command took about 55 ms, and about 100 ms with Zod loaded (measured on the operator's machine, Node 24.18).

