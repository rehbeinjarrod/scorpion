# Specs

This folder holds **landed specs**: the fixed record of each spec once it is built. Terms follow the glossary in [CONTEXT.md](../../CONTEXT.md).

## Where a spec lives

- A spec is written and refined in its GitHub issue, and built through the sub-issues and PRs under it. It stays there until its closure.
- Write it with the `to-spec` skill, whatever session or skill led to it. The operator agrees its test seams before it is labelled `ready-for-agent`.
- At closure the spec lands here as the issue's final text: the record of what agents were authorised to build.
- A landed spec never changes, except for a link's target when the linked file moves, a `requirements:` list that only grows, a `Supersedes` section that grows only by lines matching a `supersededBy` already in a ledger, and deleting the sentence "It names no requirements.". CI enforces it with `npm run history -- check --base origin/main`. A later change to the same behaviour is a new spec, with its own issue.

## A landed spec

Open it with this front matter:

| Field | Holds |
|---|---|
| `type` | `spec` |
| `status` | `built` |
| `date` | The closure date |
| `issue` | The spec issue's URL, e.g. `https://github.com/rehbeinjarrod/scorpion/issues/32` |
| `requirements` | A list of at least one relative link, each to a requirement in [`docs/requirements/`](../requirements/) the spec delivers all or part of |
| `tags` | `[spec, …]` |

## Specs and requirements

- A spec is a slice of the requirements in [`docs/requirements/`](../requirements/). A spec that covers less than a requirement, or words it differently, is a slice, not a miss or a duplicate.
- Every spec names at least one requirement in its `requirements:` list, including each requirement it delivers only part of. `npm run docs -- check` reports a landed spec with no list, or a link in it that isn't to a requirement.
- Requirements never track the specs that slice them.

## Spec review and closure

The operator reviews a spec with the [`spec-review` skill](../../.claude/skills/spec-review/SKILL.md), which holds the review's rules, and runs it again until it is clean. A clean review opens one closure PR, which lands the spec here with its ledger beside it, accepts the spec's ADRs and closes its issue.

- The operator waives a finding by closing its sub-issue as "not planned" with a reason, and later reviews skip it.
- What a closure PR may change is stated once, in the skill's [closure step](../../.claude/skills/spec-review/SKILL.md#clean). CI enforces it on a `close-spec-` branch with `npm run specs -- closure --base origin/main`.
- The operator's merge of the closure PR is the acceptance. To reject an ADR, the operator leaves a review comment on the closure PR, and the next run redoes closure without accepting it; the operator moves that ADR to `rejected`.

## Superseding a story

A spec that replaces a story of an earlier landed spec says so under an optional `## Supersedes` heading after `User Stories`, one bullet per story: `- [<spec title>](<issue URL>) story 10[, part a]: by story 3[, part b]`. Spec review's closure step copies each line onto the old row as its `supersededBy`. `npm run specs -- check` holds both sides: each line must name a story or part of a landed ledger, by a story or part of the spec's own, with that row's `supersededBy` naming it back, and each `supersededBy` must be listed in the `Supersedes` section of the spec it names.

## The story ledger

Every spec has a **story ledger** at `docs/specs/<spec-slug>.ledger.json`, where `<spec-slug>` is the landed spec's file name without `.md`, so the two sit side by side. It records how each story is pinned: one row per story, or per part of a split story, with its class, its clause, the tests that pin it and the deletion they catch. How a story is classed is in [the `classify-stories` skill](../../.claude/skills/classify-stories/SKILL.md), and what a row holds in [the ledger's rules](../../.claude/skills/review-ledger/references/ledger.md), which spec review and the `review-ledger` skill apply.

A row that names tests also holds **mutations**, at least one: runnable versions of its `deletion`, each with a `file`, the exact `text` to change, which appears once in that file, and its `replacement`. `npm run specs -- pinned <ledger>`, `--base <ref>` for the rows a change touches, or `--all` for every ledger, proves the row with them: its named tests must catch every mutation between them, and each test at least one. A test catches a mutation only by running and failing, so one that stops the test file loading, makes it hang or only fails a hook isn't caught. A row that names no tests has `mutation` null, and is skipped.

An `eval-only` row's `evalCase` lists the eval case folders under `evals/cases/` that carry the tags `spec:<spec-slug>` and `story:<n><part>` in their `case.yaml` or `prompt.md` front matter, or is null when no case covers it. Every other row's `evalCase` is null. For a spec that lands after [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346), every `eval-only` row names a case or carries a waiver.

An `eval-only` row with no case may carry a **waiver**, the operator's acceptance of that gap: its `reason`, and its `issue`, the URL of the sub-issue the operator closed as not planned, in this repo. [The ledger's rules](../../.claude/skills/review-ledger/references/ledger.md) say when a row gets one and loses it. No other row has one, and `npm run specs -- check` rejects a waiver beside a case, or one with no reason or no such link. It can't see how the sub-issue was closed: spec review reads that, and raises and removes a waiver that doesn't hold.

When a later spec's rows name a case an earlier spec's rows also name, add the later spec's tags beside the earlier ones in the PR that commits its ledger. After closure marks the earlier rows superseded, their tags may stay on the case. On a case with a story tag, `npm test` still reports any other story or spec tag that no row accounts for.

A story that a later spec superseded keeps its row, with `supersededBy` naming the story that took over, as an ADR or a requirement records its successor: its `issue`, the superseding spec's GitHub issue URL, its `story`, and for a split story its `part`. `npm run specs -- check` reports a `supersededBy` whose spec has no landed ledger, or whose story or part that ledger has no row for. A superseded row names no tests and has no waiver, and its `mutation` and `evalCase` are null, so `specs pinned` skips it.

A **fair** mutation removes what `deletion` describes and no more. Correct one that isn't, even when the tests catch it, so that no row passes by breaking something else, such as the file's syntax. A fair mutation that the named tests miss is a coverage finding: fix the test, not the mutation.

Spec review writes it: the first review writes every row, and later reviews update it. Unlike the landed spec, the ledger is mutable: later reviews and later slices keep it current after the spec lands.
