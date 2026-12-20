---
name: classify-stories
description: Story classing, the rules a session or skill calls on to class each user story of a spec by the clauses, splitting a mixed story into parts, and to return or write each story's class and the clause that decides it.
user-invocable: false
---

# Classify stories

Class each user story of one spec by the clauses under *Classifying a story*, and hand back one entry per story, or per part of a split story. A skill that calls this one builds its ledger rows from the entries.

It takes:

- **The spec**: a landed spec's path, `docs/specs/<slug>.md`, or a spec issue's body.
- **What holds the stories now**, optional: such as the diff and code a ledger review reads. When given, a clause that asks what holds a story reads it.
- **An entries file**, optional: a path to write the entries to.

When no spec is given, say so and stop.

## Classifying a story

Class each story by these clauses, applied in order: the first that matches decides, so every story lands in exactly one class. The lower the clause, the lower the layer of the pyramid that holds the story.

0. **One-off event** → `done`. A backfill, a first run or a local-only change. `tests` is empty, and `deletion` holds the evidence. Example: [#32 story 49](../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), the first spec review running on #1, is `done`, with closure PR #60 as its evidence.
1. **Artifact** → `test`. The story names a file, front-matter field, table row, sentence or template, and what it must contain; a test fails when that content is deleted. Wording pins count: brittleness is a cost, not a reason to call the story eval-only. Example: [#32 story 4](../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a landed spec's front matter carrying its issue, is `test`, pinned by a test that fails when the `issue` row of the front-matter table is deleted.
2. **Code behaviour** → `test`. The story names a command's output, exit code or the files it writes; the test drives the command's entry function. Example: [#1 story 5](../../../docs/specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md), an uncaptured source reported as a job for capture, is `test`, pinned by driving `runWiki` with `lint`.
3. **Must hold every time, and code could check it** → `enforcer`. The rule lives in a hook, script or lint rule rather than relying on an agent remembering it; that enforcer is tested, and `tests` names its test. Example: [#32 story 8](../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a landed spec never changing after closure, is `enforcer`, pinned by driving `runHistory` with `check` on a branch that edits one.
4. **Judgement** → `eval-only`. What remains: what an agent chooses after reading a doc, rules file or skill. Only an eval case can cover it, and `tests` is empty. Example: [#32 story 12b](../../../docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md), a reviewer treating a spec that covers less than a requirement as a slice rather than a miss, is `eval-only`.

A mixed story is split into parts, each classed on its own. The text saying it is usually clause 1, and the agent doing it clause 4. For example, [#1 story 19](../../../docs/specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md) splits into 19a, the rules saying ingest leaves archived pages unchanged (`test`, clause 1), and 19b, a hook blocking archive edits other than a "see newer" link (`enforcer`, clause 3).

## The entries

Hand back one entry per story, in story order, or one per part of a split story, labelled `a`, `b`, … in order. Each entry holds:

- `story`: the story's number.
- `part`: the part's letter, or `null` for a story not split.
- `class`: `done`, `test`, `enforcer` or `eval-only`.
- `clause`: the number of the clause that decides it, `0` to `4`.

```json
[
  { "story": 1, "part": null, "class": "test", "clause": 1 },
  { "story": 2, "part": "a", "class": "test", "clause": 1 },
  { "story": 2, "part": "b", "class": "eval-only", "clause": 4 }
]
```

With an entries file named, write the entries there as one JSON array and nothing else, and say the path. Otherwise give them as one JSON array in your reply. Then go back to the skill that called this one, if any.
