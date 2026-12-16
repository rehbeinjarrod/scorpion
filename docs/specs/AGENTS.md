# Specs

This folder holds **landed specs**: the fixed record of each spec once it is built. Terms follow the glossary in [CONTEXT.md](../../CONTEXT.md).

## Where a spec lives

- A spec is written and refined in its GitHub issue, and built through the sub-issues and PRs under it. It stays there until its closure.
- Write it with the `to-spec` skill, whatever session or skill led to it. The operator agrees its test seams before it is labelled `ready-for-agent`.
- At closure the spec lands here as the issue's final text: the record of what agents were authorised to build.
- A landed spec never changes, except for a link's target when the linked file moves, a `requirements:` list that only grows, and deleting the sentence "It names no requirements.". CI enforces it with `npm run history -- check --base origin/main`. A later change to the same behaviour is a new spec, with its own issue.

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
- Requirements never track the specs that slice them, and closure never touches a requirement.

## Spec review and closure

A spec review checks the whole spec, from its issue, against the code on `main`, using its sub-issues and PRs only as pointers. The operator runs it with the [`spec-review` skill](../../.claude/skills/spec-review/SKILL.md). Two reviewers run side by side with fresh context:

- **Conformance**: does the code do what each story and decision asks? It reports missing or partial behaviour, scope creep and behaviour built wrong, quoting the spec line.
- **Coverage**: for each story, which deterministic test would fail if the behaviour were removed? A story with no such test is a finding, even when the code works. An `eval-only` story with no eval case is a finding for a spec that lands after [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346). For Eval layer and the specs that landed before it, such stories are listed, not raised.

Beside the two axes, the review checks one thing itself:

- **Baseline**: each entry in `evals/ledger.json` with no result is a finding, so a spec can't close before every eval case is recorded. Only the operator starts a recording eval run, so these findings share one sub-issue of their own, labelled `ready-for-human`, with no axis or spec line, in place of the grouping and label the Findings outcome below gives the two axes.

A survivor that `npm run mutate` lists is never a finding, on either axis: it is a question about the tests, answered while its ticket is built, and each review could raise new ones without end.

Each run ends in exactly one outcome, never both:

- **Findings.** Open the findings as sub-issues of the spec, labelled `ready-for-agent`, grouped one sub-issue per spec subsection and axis, and split when too big for one agent session; each lists its findings with their axis and spec line. The first sub-issue carries the ledger, for its PR to commit. Then stop. The findings go through the normal issue flow, and the review runs again once they are fixed. The operator waives a finding by closing its sub-issue as "not planned" with a reason, and later reviews skip it. They also skip a finding an open sub-issue already carries, matching finding by finding. A closure PR still open from an earlier clean run is closed, since the spec is no longer clean.
- **Clean.** Open one closure PR. It:
  - lands the spec here from the issue's final text, with the front matter above, its `requirements:` the list the issue names, or, when it names none, the requirements the spec delivers all or part of, named in the PR's description, and commits its ledger beside it;
  - moves each ADR whose `spec` names the issue to `accepted`, and in the same edit sets its `spec` to the landed spec's path (see [the ADR rules](../architecture/AGENTS.md));
  - carries `Closes #N` for the spec issue;
  - touches no requirement and nothing in the research wiki. CI enforces it on a `close-spec-` branch with `npm run specs -- closure --base origin/main`, which fails on any changed file outside `docs/specs/` and `docs/architecture/decisions/`.

The operator's merge of the closure PR is the acceptance. To reject an ADR, the operator leaves a review comment on the closure PR, and the next run redoes closure without accepting it; the operator moves that ADR to `rejected`.

### The story ledger

Every spec has a **story ledger** at `docs/specs/<spec-slug>.ledger.json`, where `<spec-slug>` is the landed spec's file name without `.md`, so the two sit side by side. It records how each story is pinned: one row per story, or per part of a split story, with its class, its clause, the tests that pin it and the deletion they catch.

A row that names tests also holds **mutations**, at least one: runnable versions of its `deletion`, each with a `file`, the exact `text` to change, which appears once in that file, and its `replacement`. `npm run specs -- pinned <ledger>`, or `--all` for every ledger, proves the row with them: its named tests must catch every mutation between them, and each test at least one. A test catches a mutation only by running and failing, so one that stops the test file loading, makes it hang or only fails a hook isn't caught. A row that names no tests has `mutation` null, and is skipped.

An `eval-only` row's `evalCase` lists the eval case folders under `evals/cases/` that carry the tags `spec:<spec-slug>` and `story:<n><part>` in their `case.yaml` or `prompt.md` front matter, or is null when no case covers it. Every other row's `evalCase` is null.

A story that a later spec superseded keeps its row, with `supersededBy` naming the story that took over, as an ADR or a requirement records its successor: its `issue`, the superseding spec's GitHub issue URL, its `story`, and for a split story its `part`. `npm run specs -- check` reports a `supersededBy` whose spec has no landed ledger, or whose story or part that ledger has no row for. A superseded row names no tests, and its `mutation` and `evalCase` are null, so `specs pinned` skips it.

A **fair** mutation removes what `deletion` describes and no more. Correct one that isn't, even when the tests catch it, so that no row passes by breaking something else, such as the file's syntax. A fair mutation that the named tests miss is a coverage finding: fix the test, not the mutation. When the operator waives that finding, the review drops the mutation from the ledger, and each test that then catches nothing, so that `specs pinned` can pass; the waived sub-issue records the gap.

Spec review writes it: the first review writes every row, and later reviews update it. The coverage reviewer writes the mutations with each row, and the review runs `specs pinned` on the ledger before it ends as findings or clean. Unlike the landed spec, the ledger is mutable: later reviews and later slices keep it current after the spec lands.

### Classifying a story

Class each story by these clauses, applied in order: the first that matches decides, so every story lands in exactly one class.

0. **One-off event** → `done`. A backfill, a first run or a local-only change. `tests` is empty, and `deletion` holds the evidence: a PR, issue or commit. Example: [#32 story 49](spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), the first spec review running on #1, is `done`, with closure PR #60 as its evidence.
1. **Artifact** → `test`. The story names a file, front-matter field, table row, sentence or template, and what it must contain; a test fails when that content is deleted. Wording pins count: a test pinning exact wording is brittle, but brittleness is a cost, not a reason to call the story eval-only. Example: [#32 story 4](spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a landed spec's front matter carrying its issue, is `test`, pinned by a test that fails when the `issue` row of the front-matter table is deleted.
2. **Code behaviour** → `test`. The story names a command's output, exit code or the files it writes; the test drives the command's entry function. Example: [#1 story 5](research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md), an uncaptured source reported as a job for capture, is `test`, pinned by driving `runWiki` with `lint`.
3. **Must hold every time, and code could check it** → `enforcer`. The rule moves into a hook, script or lint rule rather than relying on an agent remembering it; that enforcer is tested, and `tests` names its test. Example: [#32 story 8](spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a landed spec never changing after closure, is `enforcer`, pinned by driving `runHistory` with `check` on a branch that edits one.
4. **Judgement** → `eval-only`. What remains: what an agent chooses after reading a doc, rules file or skill. Only an eval case can cover it, and `tests` is empty. Example: [#32 story 12b](spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a reviewer treating a spec that covers less than a requirement as a slice rather than a miss, is `eval-only`.

A mixed story is split into parts, each classed on its own and labelled `a`, `b`, …. The rules or skill text saying it is clause 1, and the agent doing it usually clause 4. For example, [#1 story 19](research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md) splits into 19a, the rules saying ingest leaves archived pages unchanged (`test`, clause 1), and 19b, a hook blocking archive edits other than a "see newer" link (`enforcer`, clause 3).
