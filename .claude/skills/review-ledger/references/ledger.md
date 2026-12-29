# The ledger's rules

## A row

A story ledger has one row per story of its landed spec, or one per part of a split story, labelled `a`, `b`, …. Its shape is `schemas/ledger.schema.json`. Each row holds:

- `class` and `clause`: how the story is pinned, by the clauses of the `classify-stories` skill.
- `tests`: the deterministic tests that fail when the story's behaviour is removed, each by its file and its innermost `test(` or `it(` title.
- `deletion`: what removing the behaviour breaks; for a `done` row, its evidence, a PR, issue or commit.
- `mutation`: on a row that names tests, one or more runnable versions of its `deletion`, each a `file`, the exact `text` to change, which appears once in that file, and its `replacement`. The row's tests must catch every mutation between them, and each test at least one. A row that names no tests has `mutation` null.
- `evalCase`: on an `eval-only` row, the eval case folders under `evals/cases/` tagged with the spec and story, or null when none covers it. Null on every other row. A case may carry the tags of several specs.
- `waiver`: only on an `eval-only` row with no case whose gap the operator accepted, with a `reason`, the operator's, and an `issue`, the URL of the sub-issue they closed as not planned. Write one only from such a sub-issue. Drop it when the row gains a case or changes class.
- `supersededBy`: only on a story a later spec superseded, naming the `issue`, `story` and any `part` that took over. Such a row names no tests and has no `waiver`, and its `mutation` and `evalCase` are null.

A test pins a story only when breaking the behaviour turns it red: read its assertions. It catches a mutation only by running and failing, so one that stops the test file loading, makes it hang or only fails a hook doesn't count.

## A fair mutation

A fair mutation removes what `deletion` describes and no more. Correct one that isn't, even when the tests catch it, so that no row passes by breaking something else, such as a file's syntax. A fair mutation the named tests miss leaves the row unpinned: the test needs fixing, never the mutation. Never weaken, swap or drop a fair mutation to make `specs pinned` pass.

## Settling the check and the proof

`npm run specs -- check` checks a ledger's facts, and `npm run specs -- pinned` proves its rows. Settle each finding they report for a row you may change:

- **A check finding**, such as a test title that doesn't match: fix that row's facts from the code, never its class.
- **A mutation no named test catches** (`mutation-uncaught`): when it isn't fair, correct it. When it is fair, the row is **unpinned**: keep the mutation and the tests it should fail.
- **A named test that catches nothing** (`test-catches-nothing`): add the fair mutation it catches, or drop the test from the row. Leave it when it is the test to fix in an unpinned row.
- **A named test that fails or doesn't run** (`test-fails`, `test-not-run`): name one that pins the story, or drop it.

A `test` or `enforcer` row left with no tests has `mutation` null, and is unpinned too: `specs pinned` skips it, so find it by reading the ledger.

Run both commands again after each change, until all they report is unpinned rows and findings for rows you may not change.
