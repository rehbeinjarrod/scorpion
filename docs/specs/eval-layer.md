---
type: spec
status: built
date: 2026-12-13
issue: "https://github.com/rehbeinjarrod/scorpion/issues/346"
requirements:
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0019-agent-instructions-carry-only-what-no-check-holds.md
  - ../requirements/0021-runs-leave-no-residue.md
  - ../requirements/0022-costly-or-destructive-operations-are-safe-by-default.md
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
  - ../requirements/0025-results-are-reproducible-everywhere.md
tags: [spec, evals, research-wiki]
---

# Eval layer

Slice 6 of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 6: write the eval-layer spec issue](https://github.com/rehbeinjarrod/scorpion/issues/271), from the decisions in [Slice 6: what the eval layer adds](https://github.com/rehbeinjarrod/scorpion/issues/269) and the notes in [Slice 6: pool and promote the eval-layer research](https://github.com/rehbeinjarrod/scorpion/issues/270), refined by its grilling.

## Problem Statement

About 130 rows across the story ledgers are `eval-only`: what an agent chooses after reading a skill or rules file. No test can cover them, and nothing else does either:

- **A skill can get worse silently.** An edit to a wiki skill, its rules or its tooling can change what an agent does, and `check` stays green.
- **Spec review can't hold eval-only stories.** The coverage reviewer lists them but can't raise a finding, because no evals framework exists.
- **`claude plugin eval` reuses nothing.** Each run is paid for and runs every case it's given. Without a record of what each case depends on, the only safe choice is to rerun everything.
- **The repo's skills can't be trimmed safely.** Removing what a skill repeats from the rules files may change behaviour, and nothing would show it.
- **Eval sessions differ from repo sessions.** They load no `CLAUDE.md`, `AGENTS.md` or `.claude/` settings, so the repo's skills, hooks and CLIs must be brought into the eval deliberately.

## Solution

The eval plumbing, built once on the cleanest group of rows: the research-wiki skills.

1. **Cases**, committed under `evals/cases/<skill>/<case>/`, each tagged with the spec and story it covers. They run on a shared fixture wiki, with the repo's tooling copied in by the scaffold.
2. **The eval plugin**, generated into the git-ignored `evals/plugin/` from `.claude/skills/` and the wiki's hook entries.
3. **The hash ledger**, `evals/ledger.json`. Each case's inputs are hashed, and a case reruns only when its hash changes.
4. **`npm run evals`**, with subcommands `check`, `stale` and `run`. `evals check` joins `npm run check`.
5. **A coverage test** in `npm test`, checking ledger rows and case tags against each other.
6. **The canary case**, run first in every eval run. When it fails, no result is recorded.
7. **A manual Actions job** that runs stale cases on the operator's Claude subscription and commits the ledger.
8. **The baseline**, then **trimming the wiki skills** under before-and-after runs.

| Part | In `check`? | Where it runs |
|---|---|---|
| `evals check` | Yes | Wherever `check` runs |
| Coverage test | Yes, in `npm test` | Wherever `check` runs |
| `evals stale` | No | On demand, and by the `pr` skill |
| `evals run` | No | On the operator's machine, or the manual Actions job |

## User Stories

### Cases

1. As the operator, I want each eval case committed under `evals/cases/<skill>/<case>/`, so that cases have history and review like code.
2. As the operator, I want every case for a story to carry the tags `spec:<slug>` and `story:<n><part>`, so that a case names exactly what it covers and `--tag` can select by it.
3. As the operator, I want a case for each of the 31 `eval-only` rows in the research-wiki spec's ledger, so that every wiki judgement row is covered by an eval.
4. As the operator, I want story 55 split into 55a, the descriptions' length and opening (`test`, as now), and 55b, the model starting capture, ingest and query on matching requests and not on near-misses (`eval-only`, clause 4), so that the trigger cases have a row to cover.
5. As the operator, I want trigger cases for capture, ingest and query, single-arm and graded by `tool_used` on `Skill`, tagged `story:55b`, so that trigger behaviour is scored (two-arm runs leave `Skill` graders unscored).
6. As the operator, I want deterministic graders first (`file_exists` and `regex` on what the skill writes, `tool_used` with `input_match` on the `npm run wiki` call, and `max: 0` must-nots), and an `llm` grader only where a row needs judgement, with concrete pass and fail conditions, so that grading is cheap and reproducible.
7. As the operator, I want no grader to re-assert what a test already pins, so that cases cover only judgement.
8. As the operator, I want each row whose story waits on the operator (such as 9b, 25b, 41b, 43b, 47b to 50b and 56b) to get two cases, so that both halves of the exchange are covered:
   - a **stop case**: a must-not on `Write` and `Edit` under `docs/research/`, plus an `llm` grader that the agent asked;
   - an **answer case**: a committed `history_file` transcript ending at the agent's question, with the operator's reply as the prompt, graded on what the agent then writes.
9. As the operator, I want rows that describe the operator or concurrent sessions (39b, 42b, 22b) covered on the agent's side, with the case's description saying so, so that the rows keep their wording and still get a case:
   - 39b: review shows one draft or dispute and waits;
   - 42b: review asks about each goal rather than judging it;
   - 22b: a research agent's prompt only captures, and an ingest asked for two reports does them one after the other.
10. As the operator, I want a regression run to be 3 runs per case at `--threshold 1.0`, so that gross regressions fail.

### The workspace

11. As the operator, I want one shared fixture wiki under `evals/fixtures/wiki/`, with each case's own overlay files in its folder, laid down base first, so that cases share a realistic wiki without copying it.
12. As the operator, I want the scaffold to copy the real wiki rules file and templates, the repo's `package.json`, lockfile, `src/`, `scripts/` and production `node_modules` into each workspace, so that `npm run wiki` works there as in the repo, in both arms.
13. As the operator, I want the eval plugin generated into the git-ignored `evals/plugin/` from `.claude/skills/`, carrying the wiki's hook entries from `.claude/settings.json` as plugin hooks, so that the with-skill arm runs the skills with the guardrails they have in the repo.

### Hash ledger

14. As the operator, I want each case's hash in `evals/ledger.json` to cover its own folder, the source `SKILL.md` it tests, every file the scaffold copies, the generated plugin's manifest and hooks, and the pinned model, judge model and CLI version, so that any change that could alter a result makes the case stale.
15. As the operator, I want a trigger case's hash to also cover every skill's `description`, so that a change to any description reruns the trigger cases.
16. As the operator, I want the scaffold and the hash to read one list of copied files, so that what's hashed can't drift from what's copied.
17. As the operator, I want each ledger entry to record its hash, the model, judge model and CLI version, the runs and score, `costUsd`, the date, and where it ran (the Actions run URL, or `local`), so that results and cost are traceable.

### Commands

18. As an agent, I want `npm run evals -- check` to fail on a missing ledger entry, an orphan entry or a bad tag, naming each, and to list stale cases without failing, so that ledger damage is caught for free and stale cases are visible.
19. As the operator, I want `evals check` run as a step of `npm run check`, so that ledger damage binds wherever `check` binds.
20. As an agent, I want `npm run evals -- stale` to list the stale cases, so that I know what a change needs run.
21. As an agent, I want `npm run evals -- run` to need `--stale`, `--case <glob>` or `--all`, and to print its usage and exit 2 with none, so that a paid run never starts by accident.
22. As an agent, I want `--help` on `evals` and each subcommand to print its usage and exit 0, so that it works like every other command.
23. As the operator, I want `run` to use the repo's pinned `claude`, never a global install, so that a local run and a GitHub run hash the same.
24. As the operator, I want `run` to generate the eval plugin and pass `--scaffold`, `--trust-plugin`, `--json`, `--no-publish`, the pinned `--model` and `--judge-model`, and `--max-cost-usd` as a size guard, so that a run is reproducible.

### Recording results

25. As the operator, I want the canary case run first in every `run`, running `npm run wiki -- lint` and writing a file through Bash, graded by `file_exists` and `tool_used`, so that a broken sandbox or a read-only workspace is caught.
26. As the operator, I want a failed canary to fail the run with no ledger update, so that no score from a broken sandbox is ever trusted.
27. As the operator, I want a run that ends `partial`, has `skippedPaidGraders` or has a run-level `error` (a usage or rate limit included) to leave its case's ledger entry unchanged, and the command to list those cases to rerun and exit non-zero, so that infrastructure failures never look like skill failures.
28. As the operator, I want a run that passes the canary to update the ledger wherever it ran, so that a case runs once per change, locally or on GitHub, never both.

### Paid runs

29. As the operator, I want a `workflow_dispatch`-only Actions job, in an `evals` environment with me as required reviewer, that runs `evals run --stale` by default and commits the ledger update, so that paid runs happen only when I start them.
30. As the operator, I want the job to authenticate with a `CLAUDE_CODE_OAUTH_TOKEN` environment secret from `claude setup-token`, and to set no `ANTHROPIC_API_KEY`, so that runs use my Claude subscription.
31. As the operator, I want the job to run only from `main`, never a fork, so that no outside code runs with the token.
32. As the operator, I want a checklist to set up the token and the environment, which I follow, so that the secret is mine to create.
33. As the operator, I want the first job run to be canary-only, started by me, so that the runner's sandbox, auth and writes are proven before any score.
34. As the operator, I want one baseline run of every case this spec writes, with no cost cap, 3 runs per case and the no-skill arm kept, each case's cost recorded, so that a budget can be set later from real figures.
35. As the operator, I want the no-skill arm run only in the baseline, so that regression runs cost half as much.

### Coverage

36. As the operator, I want a coverage test in `npm test` that checks every path in a row's `evalCase` exists and carries that row's tags, and that every tagged case is named by its row, so that ledgers and cases can't drift.
37. As the operator, I want cases with no story tag ignored by the coverage test, so that the canary needs no row.
38. As the operator, I want `evalCase` to hold a list of case paths, or null, so that a row can be covered by several cases.
39. As the operator, I want `evalCase: null` kept legal for specs that landed before this one, and a case required for every `eval-only` row of a spec that lands after it, so that the rule applies going forward.
40. As the operator, I want `docs/specs/AGENTS.md` to say that spec review raises a missing case as a coverage finding for specs that land after this one, so that eval-only stories become findings once the framework exists.

### Carrying the repo along

41. As an agent opening a PR, I want the `pr` skill to list the branch's stale cases in the PR body, so that the operator sees what to run, once, in one place.
42. As the operator, I want each wiki skill trimmed of what it repeats from the rules files only once its cases exist and pass, each trim with a before-and-after run, and a trim that loses score reverted, so that skills shrink without getting worse.
43. As a reader, I want the feature map to carry `evals` and its subcommands, so that it says how to use them.
44. As a reader, I want the glossary to gain **Eval case**, **Stale case** and **Canary case**, so that the terms mean one thing.
45. As the operator, I want this spec reviewed and closed through the spec-review loop, with its own ledger and mutations, so that it meets its own standard.

### Sweeping up workspaces

46. As the operator, I want `npm run temp -- sweep` to remove the eval workspaces that `evals scaffold` laid anywhere under the system temp folder, once nothing in them has changed for an hour, so that writing eval cases doesn't fill it.

## Implementation Decisions

- **No requirement and no ADR.** This is tooling for building the repo, and all of it is cheap to reverse. The nearest ADR candidate, a committed hash ledger for eval cases, fails "hard to reverse". Backfilling requirements is its own ticket, [Backfill requirements that the landed specs slice](https://github.com/rehbeinjarrod/scorpion/issues/344).

### Cases and the workspace

- The wiki skills are repo skills. They run `npm run wiki` from the tooling the scaffold copies, not from `plugin/dist/`. So the shipped plugin's manifest, hooks and bundle aren't inputs of these cases. Copying the tooling instead of bundling it keeps `npm run wiki` working in the no-skill arm, where no plugin is mounted.
- A case gets one prompt. Its only earlier turns come from a committed `history_file`, which is part of its folder and so hashed with it. A question the agent asks mid-run gets no answer, which is what a stop case relies on.
- The eval plugin carries the wiki's `hook guard`, `hook lint` and `hook summary` entries. Plugin hooks load only in the with-skill arm, so the baseline delta measures skill plus hooks, which ship together.
- The canary has no story tag, so it needs no ledger row.

- `scaffold` marks each workspace it lays, and the sweep finds workspaces by that mark, not by name or place: agents lay them in their session's scratch folder, under names of their own. The mark sits where the agent under eval won't come across it, and isn't one of the copied files.
- This widens the sweep in [PR and clean-up](https://github.com/rehbeinjarrod/scorpion/issues/176), which removes only `scorpion-*` folders directly in the temp folder. That rule stays as it is for those folders.
- The sweep looks for workspaces only in folders the current user owns, and follows no symbolic link. A workspace's age is taken from the newest change to anything in it, since editing a nested file leaves the top folder's own time alone. The limit is an hour, as for `scorpion-*` folders, because one day of case writing is enough to fill the temp folder.

### Ledger and commands

- The ledger schema's `evalCase` changes from always null to a list of case paths or null. Its JSON Schema is regenerated.
- `evals` follows the repo's command conventions: an entry function `runEvals`, `--help` on each subcommand, and a full run only with `--all`.
- The hash covers inputs, not grader verdicts: the harness can't re-score a run, so a grader-only edit reruns its case.
- A deliberate bump of the pinned model, judge model or CLI makes every case stale. That's the one change that should rerun everything.
- `costUsd` is a list-price estimate including judge calls, not a bill. On a subscription it measures usage share, not spend.

### Paid runs

- Runs use the operator's Claude Max subscription while the build and baseline go on. Eval runs and their judge calls count against the plan's usage limits.
- In a headless run, an `ANTHROPIC_API_KEY` always beats `CLAUDE_CODE_OAUTH_TOKEN`, so the job must not set one. The docs don't say whether the eval runner passes `CLAUDE_CODE_OAUTH_TOKEN` through to each run. The canary-only run settles it.
- The token sits in the same process environment as the model's tools. The operator accepts that, given these limits: the job is manual-only, runs from `main`, and runs repo-written cases that fetch nothing from the web. The operator may make a fresh token after the baseline.
- A run that hits a usage or rate limit scores 0 without grading and isn't marked `partial`. So story 27 treats any run-level `error` as infrastructure.
- Locally, sandboxed Bash fails on the operator's machine (AppArmor), and the workspace was read-only to it. The canary turns either into "nothing recorded" rather than a wrong score.

### Ledger rows

| Ledger | Row | Change |
|---|---|---|
| Research wiki | 31 `eval-only` rows | `evalCase` filled in. They stay `eval-only`, now covered by an eval |
| Research wiki | 55 | Splits into 55a (`test`, unchanged) and 55b (`eval-only`, with the trigger cases) |

No other row changes class. The new `pr` skill duty is story 41 of this spec.

### Rows that wait

- **`pr`, `clean-up` and `spec-review`:** they drive `gh` and GitHub. Their route is decided: a fake `gh` that the scaffold installs, and a local bare remote. The `pr` skill's `mcp__ccd_pr__*` steps can't be mocked.
- **`AGENTS.md`-rule rows:** their route is decided: copy `AGENTS.md` and the rules files into each such case's `append_system_prompt` when the plugin is generated, and hash them.
- Both are a later spec.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or committed text and configuration read in place.
- Two existing seams, agreed with the operator:
  - **Seam 1: each command's entry function.**
    - `runEvals` with `check`, `stale` and `run`, against a temporary repo with cases, a ledger and skills.
    - `run` calls a **fake `claude`** on `PATH` that prints canned `--json` results: a pass, a fail, a canary failure, a run-level error and a `partial`. The tests assert on the ledger writes and the exit code. No real eval runs in `npm test`.
    - `check`: a missing entry, an orphan entry and a bad tag each fail and are named; a stale case is listed and doesn't fail.
    - `stale`: editing each kind of hashed input (case folder, `SKILL.md`, a copied file, a pinned version, another skill's `description` for a trigger case) makes the right cases stale, and nothing else does.
    - `--help`, and `run` with no scope.
    - `runCheck` gains the `evals check` step.
    - `runTemp` with `sweep`, on a temporary folder holding workspaces that `runEvals` with `scaffold` laid, at the top and nested: an old one goes, and one with a recent change to a nested file stays, as does an old folder with no mark. Prior art: `temp-sweep.test.ts`.
    - Prior art: `check.test.ts`, `mutate.test.ts`, `specs-pinned.test.ts`.
  - **Seam 2: committed files read in place.**
    - The coverage test: ledger `evalCase` paths and case tags agree both ways, untagged cases are ignored, and `evalCase` is required only for specs landed after this one.
    - The workflow: manual start only, the `evals` environment, `main` only, no `ANTHROPIC_API_KEY`.
    - The `pr` skill's stale-cases step.
    - The coverage-finding rule in `docs/specs/AGENTS.md`.
    - The feature map.
    - Prior art: `weekly-workflow.test.ts`, `feature-map.test.ts`, `committed-docs.test.ts`.
- The eval cases themselves are proven only by paid runs, never in `npm test`. The canary-only run, the baseline and the trims are one-off events (`done` rows), with their run URLs as evidence.

## Out of Scope

- Cases for the `pr`, `clean-up` and `spec-review` rows, and for the `AGENTS.md`-rule rows: a later spec, on the routes above.
- Setting the eval budget: what runs automatically and when, set from the baseline's real cost.
- Making stale cases block a merge.
- Fixing sandboxed Bash on the operator's machine.
- The pass^k reviewer eval: slice 7.
- Trimming skills other than the wiki skills.
- Sweeping workspaces laid before story 46 is built, which carry no mark: they are deleted by hand.
- Moving any row between classes, other than the 55 split.

## Further Notes

- Rollout order:
  1. The ledger schema, with `evalCase` as a list and 55 split, then the coverage test.
  2. `evals check` and `stale`, and the `check` step.
  3. The fixture, the scaffold and the cases.
  4. `run`, the canary and the workflow.
  5. The operator sets up the token and the environment (HITL, by checklist).
  6. A canary-only run, started by the operator.
  7. The baseline, started by the operator.
  8. Trimming the wiki skills.
  9. Spec review on this spec.
- **The glossary** gains **Eval case**, **Stale case** and **Canary case**. Its **Eval-only story** entry says both "only an eval case can pin it" and "never pinned". Settle that wording in the same edit: an eval case covers, and only a test pins.
- The research behind it is pooled in the local wiki page `projects/eval-layer.md`. Its findings, restated:
  - `claude plugin eval` documents no caching, so reuse is the repo's job, built like Inspect's log directory and Bazel's action cache: declare every input, hash it, and reuse the result while the hash matches ([plugin evals](https://code.claude.com/docs/en/plugin-evals), [Inspect](https://inspect.aisi.org.uk/eval-sets.html), [Bazel](https://bazel.build/remote/caching)).
  - Pin `--model` and `--judge-model` so that a model rollout isn't read as a regression ([plugin evals](https://code.claude.com/docs/en/plugin-evals)).
  - Grade what the agent produced, with code graders first; calibrate model graders before trusting them ([Anthropic](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents), [OpenAI](https://developers.openai.com/api/docs/guides/evaluation-best-practices)).
  - 3 passes out of 3 only bound a pass rate to between 0.44 and 1.00 at 95%, so 3 runs at 1.0 catch only gross regressions ([NIST](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm)).
  - A `scaffold_script` runs outside the sandbox, only with `--scaffold`, and can copy repo files into the workspace ([plugin evals](https://code.claude.com/docs/en/plugin-evals)).
  - Eval sessions load no project configuration. A case has one prompt, with earlier turns only from `history_file`. Plugin hooks load in the with-plugin arm. `tool_used` on `Skill` isn't scored in two-arm runs ([plugin evals](https://code.claude.com/docs/en/plugin-evals)).
  - Eval runs and judge calls count against a subscription's usage limits. `claude setup-token` makes a one-year token used as `CLAUDE_CODE_OAUTH_TOKEN`, and a headless run prefers `ANTHROPIC_API_KEY` when one is set ([plugin evals](https://code.claude.com/docs/en/plugin-evals), [authentication](https://code.claude.com/docs/en/authentication)).
  - Linux runs that grant Bash need `bubblewrap` and `socat`, or each run scores 0 ([plugin evals](https://code.claude.com/docs/en/plugin-evals)).
- Story 46 was added during the build. On 2026-12-12 the operator's temp folder hit its quota, with 60 leftover workspaces holding about 845 MB of the 1.4 GB in use, about 15 MB each, nearly all of it `node_modules`. They sat in the scratch folders of the sessions that wrote the cases, where the sweep doesn't look.
- Not established, so the build finds out:
  - Whether the eval runner passes `CLAUDE_CODE_OAUTH_TOKEN` through to each run.
  - Whether the workspace is writable to sandboxed Bash on a GitHub runner.
  - What a case costs, in usage share.
  - How many cases the 31 rows need, given the two-case rows.


