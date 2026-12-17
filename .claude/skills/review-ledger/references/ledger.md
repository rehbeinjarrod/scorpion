# The ledger's rules

## A row

A story ledger has one row per story of its landed spec, or one per part of a split story, labelled `a`, `b`, …. Its shape is `schemas/ledger.schema.json`. Each row holds:

- `class` and `clause`: how the story is pinned, by the clauses below.
- `tests`: the deterministic tests that fail when the story's behaviour is removed, each by its file and its innermost `test(` or `it(` title.
- `deletion`: what removing the behaviour breaks; for a `done` row, its evidence, a PR, issue or commit.
- `mutation`: on a row that names tests, one or more runnable versions of its `deletion`, each a `file`, the exact `text` to change, which appears once in that file, and its `replacement`. The row's tests must catch every mutation between them, and each test at least one. A row that names no tests has `mutation` null.
- `evalCase`: on an `eval-only` row, the eval case folders under `evals/cases/` tagged with the spec and story, or null when none covers it. Null on every other row.
- `supersededBy`: only on a story a later spec superseded, naming the `issue`, `story` and any `part` that took over. Such a row names no tests, and its `mutation` and `evalCase` are null.

A test pins a story only when breaking the behaviour turns it red: read its assertions. It catches a mutation only by running and failing, so one that stops the test file loading, makes it hang or only fails a hook doesn't count.

## A fair mutation

A fair mutation removes what `deletion` describes and no more. Correct one that isn't, even when the tests catch it, so that no row passes by breaking something else, such as a file's syntax. A fair mutation the named tests miss leaves the row unpinned: the test needs fixing, never the mutation. Never weaken, swap or drop a fair mutation to make `specs pinned` pass.

## Classifying a story

Class each story by these clauses, applied in order: the first that matches decides, so every story lands in exactly one class. The lower the clause, the lower the layer of the pyramid that holds the story.

0. **One-off event** → `done`. A backfill, a first run or a local-only change. `tests` is empty, and `deletion` holds the evidence. Example: [#32 story 49](../../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), the first spec review running on #1, is `done`, with closure PR #60 as its evidence.
1. **Artifact** → `test`. The story names a file, front-matter field, table row, sentence or template, and what it must contain; a test fails when that content is deleted. Wording pins count: brittleness is a cost, not a reason to call the story eval-only. Example: [#32 story 4](../../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a landed spec's front matter carrying its issue, is `test`, pinned by a test that fails when the `issue` row of the front-matter table is deleted.
2. **Code behaviour** → `test`. The story names a command's output, exit code or the files it writes; the test drives the command's entry function. Example: [#1 story 5](../../../../docs/specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md), an uncaptured source reported as a job for capture, is `test`, pinned by driving `runWiki` with `lint`.
3. **Must hold every time, and code could check it** → `enforcer`. The rule lives in a hook, script or lint rule rather than relying on an agent remembering it; that enforcer is tested, and `tests` names its test. Example: [#32 story 8](../../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a landed spec never changing after closure, is `enforcer`, pinned by driving `runHistory` with `check` on a branch that edits one.
4. **Judgement** → `eval-only`. What remains: what an agent chooses after reading a doc, rules file or skill. Only an eval case can cover it, and `tests` is empty. Example: [#32 story 12b](../../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a reviewer treating a spec that covers less than a requirement as a slice rather than a miss, is `eval-only`.

A mixed story is split into parts, each classed on its own. The text saying it is usually clause 1, and the agent doing it clause 4. For example, [#1 story 19](../../../../docs/specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md) splits into 19a, the rules saying ingest leaves archived pages unchanged (`test`, clause 1), and 19b, a hook blocking archive edits other than a "see newer" link (`enforcer`, clause 3).
