---
type: spec
status: built
date: 2026-12-05
issue: "https://github.com/rehbeinjarrod/scorpion/issues/82"
requirements:
  - ../requirements/0009-a-whole-spec-is-reviewed-against-the-code-before-it-can-close.md
  - ../requirements/0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
  - ../requirements/0029-each-record-shape-is-defined-once-and-validated-everywhere.md
  - ../requirements/0030-each-domain-term-has-one-meaning-everywhere.md
  - ../requirements/0031-commands-are-machine-readable.md
tags: [spec, story-ledger, spec-review, coverage]
---

# Story ledger

Slice 0 of [Trust pyramid and evals: converge spec review](https://github.com/rehbeinjarrod/scorpion/issues/72). Written by [Slice 0: write the story-ledger spec issue](https://github.com/rehbeinjarrod/scorpion/issues/75), from the decisions in [Slice 0: the test/eval decision rule and the story ledger's form](https://github.com/rehbeinjarrod/scorpion/issues/73).

## Problem Statement

Spec review's coverage reviewer asks, for each story, which deterministic test would fail if the behaviour were removed. Running it on #1 and #32 showed the answer isn't stable:

- **No written rule decides the class.** Whether a story is test-pinnable, needs an enforcer, or is eval-only is decided afresh by each reviewer run, so the same story flips between runs and findings come and go.
- **Nothing records the answer.** Each run starts from nothing. A later run can't tell what changed since the last one, or why a story's class flipped.
- **Nothing checks the record.** A test a story relies on can be renamed or deleted and no check notices; a story can be silently skipped.
- **One sub-issue per finding balloons the tracker.** Most coverage findings are small, and a review that opens one issue for each buries the work in ticket count.

## Solution

Every spec gets a **story ledger**: a committed, machine-readable record of how each of its stories is pinned, one row per story or per part of a split story, written under one ordered decision rule.

- **The rule** lives in the specs rules file. Clauses apply in order and the first that matches decides: a one-off event is `done` with its evidence; a story naming an artifact or a command's behaviour is `test`; a rule that must hold every time and that code could check is `enforcer`; what remains is an agent's judgement, `eval-only`. A mixed story is split into parts, each classed on its own.
- **The ledger** sits beside the landed spec as `docs/specs/<spec-slug>.ledger.json`. Unlike the landed spec, it changes: later reviews, and later slices, update it.
- **Spec review writes it.** The first review writes every row; later reviews report only the rows that changed, each with a reason. The ledger reaches `main` with the next PR: the first findings sub-issue carries it, or the closure PR does when the first run is clean.
- **A specs check** verifies every ledger mechanically: its shape, that every named test exists, and, once the spec has landed, that every story has a row.
- **Findings are grouped**: one sub-issue per spec subsection and axis, each sized to one agent session.
- **#1 and #32 get their ledgers now**, recording the state the repo is in after this slice. Gaps they reveal become grouped sub-issues of this spec.

The glossary gains Story ledger, Pinned and Eval-only story.

## User Stories

### The decision rule

1. As the operator, I want one written rule that classifies each story as `test`, `enforcer`, `eval-only` or `done`, so that a story's class doesn't depend on which reviewer run looked at it.
2. As the operator, I want the rule's clauses applied in order with the first match deciding, so that every story lands in exactly one class.
3. As the operator, I want clause 0 to class a one-off event (a backfill, a first run, a local-only change) as `done`, with evidence such as a PR or issue link, so that rollout stories get a row without pretending a test or eval could pin them.
4. As the operator, I want clause 1 to class a story that names a file, front-matter field, table row, sentence or template, and what it must contain, as `test`, so that deleting that content turns a test red.
5. As the operator, I want a test that pins exact wording to count as pinning, so that its brittleness is treated as a cost, not a reason to call the story eval-only.
6. As the operator, I want clause 2 to class a story that names a command's output, exit code or the files it writes as `test`, driven through the command's entry function, so that behaviour is pinned the way the repo already tests it.
7. As the operator, I want clause 3 to class a rule that must hold every time, and that code could check, as `enforcer`, so that such rules move into a tested hook, script or lint rule rather than relying on an agent remembering.
8. As the operator, I want clause 4 to class what remains, what an agent chooses after reading a doc, rules file or skill, as `eval-only`, so that only true judgement waits for evals.
9. As the operator, I want a mixed story split into parts, each classed on its own, so that the part a test can pin is held to the test bar even when the rest is judgement.
10. As an agent, I want the rule in the specs rules file with one worked example per clause from #1 or #32, so that I can classify a story without being told.
11. As an agent, I want the specs rules file to say where the ledger lives and who writes it, so that I can find and update it.

### The ledger

12. As the operator, I want each spec's ledger at `docs/specs/<spec-slug>.ledger.json`, named by the same slug rule as the landed spec, so that the two sit side by side.
13. As the operator, I want the ledger to name its spec issue's URL, so that a ledger traces to its spec before the spec has landed.
14. As the operator, I want one row per story, or per part of a split story, carrying the story's number, its part label when split, its class, its clause, the tests that pin it, and the deletion those tests kill, so that the ledger is a story-to-test traceability matrix.
15. As the operator, I want a row to name any number of tests, each by file and test title, so that a story pinned by several tests records them all.
16. As the operator, I want `mutation` and `evalCase` columns present and null, so that slices 4 and 6 fill them without changing the ledger's shape.
17. As the operator, I want a `test` or `enforcer` row with no tests to be a coverage finding, so that unpinned behaviour is visible.
18. As the operator, I want `eval-only` and `done` rows never to be findings, so that the review doesn't raise work nobody can do yet.
19. As the operator, I want the ledger to stay mutable after its spec lands, so that later reviews and slices keep it current while the landed spec stays fixed.
20. As a developer, I want the ledger's shape defined once in Zod and generated to JSON Schema, so that it follows the repo's schema rule.

### The specs check

21. As the operator, I want a specs command that checks every ledger and reports JSON findings, exiting non-zero when there are any, so that skills, tests and later CI can act on it.
22. As the operator, I want the check to report a ledger that doesn't match its schema, so that malformed ledgers can't be committed.
23. As the operator, I want the check to report a named test whose file is missing, or whose file holds no test with that title, so that renaming or deleting a test can't silently unpin a story.
24. As the operator, I want the check to report a landed spec story with no row, so that no story can be skipped.
25. As the operator, I want the check to report a row naming a story number the landed spec doesn't have, so that the ledger can't drift from the spec.
26. As the operator, I want the check to report split parts of one story that share a part label, or a split story mixing labelled and unlabelled rows, so that each part is identifiable.
27. As the operator, I want the check to report a landed spec with no ledger, so that every built spec is classified.
28. As the operator, I want the check to report a ledger whose file name doesn't match the landed spec carrying its issue, so that the two stay side by side.
29. As the operator, I want a ledger whose spec hasn't landed checked only for its schema and its named tests, so that in-flight ledgers on `main` pass while their stories still live in the issue.
30. As the operator, I want a `test` or `enforcer` row with no tests not to fail the check, so that whether a gap matters stays the review's call, which I can waive.
31. As the operator, I want the test suite to run the check over the repo's own specs folder and fail on any finding, so that `npm test` binds every committed ledger.

### Spec review writes and keeps the ledger

32. As the operator, I want the coverage reviewer to classify each story by the rule in the specs rules file rather than restating it, so that the rule has one home.
33. As the operator, I want the first review of a spec to return the full ledger, so that every story is classified once.
34. As the operator, I want a later review to read the existing ledger and report only the rows that changed, each with a reason for any class flip, so that runs converge on what's new.
35. As the operator, I want the reason for a flip kept in the review report and the PR, not in a column, so that the ledger stays a current record and git holds the history.
36. As the operator, I want a findings run to put the ledger, new or updated, in its first sub-issue's body for that sub-issue's PR to commit, so that the ledger reaches `main` with the next PR and a run still has one outcome.
37. As the operator, I want a clean run to commit the ledger in the closure PR, so that a spec whose first review is clean still lands with its ledger.
38. As the operator, I want closure's own file check to allow the spec's ledger beside the landed spec and accepted ADRs, so that the closure PR can carry it.
39. As the operator, I want the review to run the specs check on the ledger before it commits or hands it on, so that it never hands on a ledger the check would reject.
40. As the operator, I want eval-only rows listed in the coverage report but not raised as findings, so that the review keeps its current rule until evals exist.

### Grouped findings

41. As the operator, I want findings grouped into one sub-issue per spec subsection, so that a review raises a handful of tickets I can waive or close by name, not one per story.
42. As the operator, I want conformance and coverage findings in separate sub-issues even within one subsection, so that one axis can't mask the other.
43. As the operator, I want a group too big for one agent session split, so that every sub-issue stays workable.
44. As the operator, I want each grouped sub-issue to list its findings with their axis and the spec line each traces to, so that nothing is lost by grouping.
45. As the operator, I want a waived or open sub-issue matched finding by finding, so that grouping doesn't stop the sift from skipping work already decided.

### Backfill #1 and #32

46. As the operator, I want a ledger for #1, so that the research wiki's stories are classified.
47. As the operator, I want a ledger for #32, so that the spec lifecycle's stories are classified.
48. As the operator, I want each backfilled row's class and clause taken from this spec's classification, and its tests and deletion filled in from the code, so that the judgement is settled here and the facts come from the repo.
49. As the operator, I want each backfill gap, a `test` or `enforcer` row with no test, opened as a grouped sub-issue of this spec, so that the gaps are fixed or waived before this spec is clean.
50. As the operator, I want gaps whose enforcer belongs to a later slice waived with a pointer to that slice, so that nothing is built twice.
51. As the operator, I want the backfilled ledgers to record the repo as this slice leaves it, so that later slices re-review them as their new capabilities move eval-only rows to `test` or `enforcer`.

### Glossary

52. As an agent, I want CONTEXT.md to define Story ledger, Pinned and Eval-only story, so that reviews, specs and code use one meaning for each.
53. As the operator, I want "pinned" reserved for a deterministic test and "covered by an eval" for an eval case, so that the two are never confused.

### Rollout

54. As the operator, I want this spec reviewed and closed through the same loop, with its own ledger in its closure PR, so that the ledger is applied to itself.

## Implementation Decisions

- **Glossary.** Add to CONTEXT.md, under Building the product:
  - **Story ledger**: a spec's record of how each of its stories is pinned, one row per story, or per part of a split story. A one-off event in a story is recorded as done, with its evidence.
  - **Pinned**: a story is pinned when a named deterministic test fails if what the story names is deleted.
  - **Eval-only story**: a story, or part of one, that only an agent's judgement satisfies, so only an eval case can pin it. A story with an eval case is "covered by an eval", never "pinned".
- **The rule** lives in the specs rules file, under spec review. Clauses, applied in order, first match decides:
  0. **One-off event** → `done`. `tests` is empty; `deletion` holds the evidence (a PR, issue or commit).
  1. **Artifact** → `test`. A test fails when the named content is deleted. Wording pins count.
  2. **Code behaviour** → `test`. The test drives the entry function.
  3. **Must hold every time, and code could check it** → `enforcer`. The hook, script or lint rule is tested, and `tests` names that test.
  4. **Judgement** → `eval-only`.

  A mixed story is split into parts, each classed on its own; the rules or skill text saying it is clause 1, the agent doing it usually clause 4. One worked example per clause, from #1 or #32. The rules file also states the ledger's location, that it is mutable, and who writes it.
- **Ledger shape** (Zod in the schema source, generated to JSON Schema by `npm run build`, per ADR 0003):

  ```ts
  {
    issue: githubIssueUrl,             // the spec issue
    rows: Array<{
      story: number,                   // the story's number in the spec
      part?: string,                   // only on split stories: "a", "b", …
      class: "test" | "enforcer" | "eval-only" | "done",
      clause: 0 | 1 | 2 | 3 | 4,
      tests: Array<{ file: string, name: string }>,  // repo-relative file; innermost test title
      deletion: string,                // what removing it breaks; evidence for done
      mutation: null,                  // slice 4
      evalCase: null,                  // slice 6
    }>
  }
  ```

  The schema enforces the class–clause pairing (0 ↔ `done`, 1–2 ↔ `test`, 3 ↔ `enforcer`, 4 ↔ `eval-only`) and that `done` and `eval-only` rows have empty `tests`.
- **Specs command.** A new library beside the wiki's, with a thin repo entry point and an `npm run specs` script. `check` reads the specs folder and returns JSON findings, exit 1 when there are any. Rules:
  - every ledger: matches the schema; every named test's file exists and contains that title as the string literal passed to a `test(` or `it(` call (a static read; nothing is run);
  - a ledger whose `issue` matches a landed spec's front matter: its file name is that spec's slug plus `.ledger.json`; every numbered story under the landed spec's User Stories heading has at least one row; no row names a story the spec lacks; a split story's rows all carry distinct `part` labels;
  - every landed spec has a ledger;
  - any other ledger is in flight and gets only the every-ledger rules;
  - an empty `tests` on a `test` or `enforcer` row is not a finding.
- **Spec-review skill**, repo tooling, no eval:
  - the coverage brief classifies by the rule in the specs rules file and returns ledger rows: all rows on a first run; with a ledger on `main`, only the changed rows, each with its reason;
  - before handing on a ledger, the skill runs the specs check on it;
  - a findings run puts the full ledger in the first sub-issue's body, as a fenced JSON block, with an acceptance criterion to commit it; a clean run commits it in the closure PR;
  - closure's file check allows the spec's ledger;
  - findings are grouped one sub-issue per spec subsection and axis, split when too big for one session; each lists its findings with axis and spec line; the sift still matches waived and open sub-issues finding by finding;
  - eval-only rows are listed, not findings.
- **Backfill.** Ledgers for #1 and #32, classed by the table below; tests and deletions filled in from the code. Each gap is opened as a grouped sub-issue of this spec. Gaps whose enforcer belongs to a later slice are waived with a pointer: #32 14b and 42b (a CI check on closure PRs) to slice 1, #32 8 (landed specs never change) to slice 5's guard hook.
- **No requirement and no ADR.** The ledger's location is cheap to move, so it is one line in the specs rules file.

<details>
<summary>Backfill classification: #1 and #32</summary>

`T` test, `E` enforcer, `V` eval-only, `D` done; the digit is the clause. `a`/`b`/`c` are parts of a split story: `a` is usually the rules or skill text saying it, `b` the agent doing it.

**#1 Research wiki: capture, ingest, lint and PARA review** (66 stories)

| Stories | Class |
|---|---|
| 1 | a T2 (lint on source front matter and uncaptured sources), b V4 |
| 2 | a T1, b V4 |
| 3 | T1 (clipper template) |
| 4 | a T1, b V4 |
| 5 | T2 |
| 6 | a T1, b V4 |
| 7 | T2 (source guard hook) |
| 8–13 | each a T1, b V4 |
| 14 | T2 |
| 15 | a T1, b V4 |
| 16 | a T2 (schema requires `sources`/`raw`), b V4 |
| 17, 18 | each a T1, b V4 |
| 19 | a T1, b E3 (a hook blocking archive edits other than a "see newer" link) |
| 20 | a T2 (log format and index lint), b V4 |
| 21 | a T1, b T2 (the page-lint hook) |
| 22 | a T1, b V4 |
| 23–26 | each a T1, b V4 |
| 27–36 | each T2 |
| 37 | a T1, b V4 |
| 38 | T2 |
| 39 | a T2 (`wiki review`), b V4 |
| 40 | T1 (status enum, dashboard) |
| 41 | a T1, b V4 |
| 42, 43 | each a T2, b V4 |
| 44–46 | each T2 |
| 47 | a T1, b V4 |
| 48 | a T2 (committed-doc link lint), b V4 |
| 49 | a T1, b V4 |
| 50 | a T1 (`promoted-to`), b V4 |
| 51 | T2 |
| 52 | a T2 (hooks do nothing), b T1 (each skill's folder check), c V4 |
| 53–55 | each T1 |
| 56 | a T1 (`disable-model-invocation`, rules text), b V4 |
| 57 | T2 |
| 58–60 | each T1 |
| 61 | T2 (`check:generated`) |
| 62 | T1 (scripts run `node` directly) |
| 63–65 | each T2 |
| 66 | T1 |

**#32 Spec lifecycle: specs land when built, spec review and closure** (50 stories)

| Stories | Class |
|---|---|
| 1–3 | each a T1, b V4 |
| 4, 5 | each T1 |
| 6 | E3 (file name equals the title's slug) |
| 7 | T1 |
| 8 | E3 (a landed spec is unchanged since it landed) |
| 9–11 | each T1 |
| 12 | a T1, b V4 |
| 13 | a T1, b E3 (a requirement schema with no spec field, once one exists) |
| 14 | a T1, b E3 (a CI check that a closure PR touches only `docs/specs/` and ADRs) |
| 15–17 | each T1 |
| 18 | a T1 (an accepted ADR's `spec` is a path), b V4 |
| 19–21 | each a T1, b V4 |
| 22–24 | each T1 |
| 25–35 | each a T1, b V4 |
| 36–39 | each a T1, b V4 |
| 40 | T1 |
| 41 | a T1, b V4 |
| 42 | a T1, b E3 (same check as 14b) |
| 43, 44 | each T2 |
| 45 | a T1, b V4 |
| 46 | T1 |
| 47 | D0 (local-only project pages) |
| 48 | a T1, b V4 |
| 49, 50 | each D0 (first review on #1; this spec closed through its own loop) |

Rewording the spec-review skill in this slice changes text #32's `a` rows pin, so their tests are written against the new text: the landed spec stays fixed, the ledger moves.

</details>

## Testing Decisions

- Tests assert only on external behaviour: a command's JSON findings, exit code and resulting files, or committed text and data read in place. They never reach into the specs library's internals.
- **Seam 1 (new, the main one): the specs command against a temporary specs folder.** Drive its entry function with `check` and a working folder holding landed specs, ledgers and test files. One passing and one failing case for each rule of the check, including an in-flight ledger that passes with stories the check can't see. One further test runs it over the repo itself and expects no findings: that binds #1's, #32's and every later ledger. Prior art: the wiki lint tests and the test-wiki helper.
- **Seam 2 (existing): docs front matter and generated schemas.** The ledger schema is covered by `npm run build` and `check:generated`. Prior art: the docs front-matter test.
- **Seam 3 (existing): committed text read in place.** Pins for the rule's five clauses in the specs rules file, the coverage brief's pointer to it and the grouping rule in the spec-review skill, and the three glossary terms. Prior art: the committed-docs test and the wiki skills test.
- **Spec-review behaviour** (classifying, diffing, grouping) is eval-only until slice 6, and so not a finding under the rule.

## Out of Scope

- Whether a named test actually kills the deletion. Slice 7's stronger check; slice 4 fills `mutation`.
- Eval cases for eval-only rows, and the story-tag coverage test. Slice 6 fills `evalCase`.
- Building the enforcers waived to slices 1 and 5.
- Requirements in `docs/requirements/`, and an ADR for the ledger's location.
- Running the specs check in CI or a hook. Slice 1 binds it.
- An eval for the spec-review skill.

## Further Notes

- Rollout order:
  1. Rule, glossary, ledger schema and specs command, with their tests.
  2. Spec-review skill changes.
  3. Backfill #1 and #32, then open their gaps as grouped sub-issues.
  4. Spec review on this spec; its ledger lands with the next PR or its closure.
- Every later slice re-reviews the ledgers of the specs before it, as its capabilities move rows from eval-only towards test or enforcer.

