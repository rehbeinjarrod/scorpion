---
name: classify-stories
description: Story classing, the rules a session or skill calls on to class each user story of a spec by the clauses, splitting a mixed story into parts, and to return or write each story's class and the clause that decides it.
user-invocable: false
---

# Classify stories

Class the user stories of one spec, all of them or only those named, by the clauses under *Classifying a story*, and hand back one entry per story classed, or per part of a split story. A skill that calls this one builds its ledger rows from the entries.

It takes:

- **The spec**: a landed spec's path, `docs/specs/<slug>.md`, or a spec issue's body.
- **The stories to class**, optional: their numbers. When given, class those alone, and hand back entries for no other story. Without it, class every story of the spec.
- **What holds the stories now**, optional: such as the diff and code a ledger review reads. When given, a clause that asks what holds a story reads it.
- **An entries file**, optional: a path to write the entries to.

When no spec is given, say so and stop.

## Classifying a story

Hold each story at the lowest layer of the pyramid that can hold it. A lower layer tells the agents maintaining the code soonest that a change broke an earlier one, tells them the same way every run, and costs least to run. The clauses climb the pyramid: tests (1, 2), enforcers (3), evals (4). Apply them in order; the first that matches decides.

0. **One-off event** → `done`. A backfill, a first run or a local-only change. `tests` is empty, and `deletion` holds the evidence. Example: [#321 story 9](../../../docs/specs/go-public.md), the plugin's `version` raised by a patch in the PR that added its licence, is `done`, with PR #327 as its evidence.
1. **Artifact** → `test`. The story names a file, folder, front-matter field, table row, sentence or template, and what it must contain; a test fails when that content is deleted. Wording pins count: brittleness is a cost, not a reason to call the story eval-only. Example: [#321 story 2](../../../docs/specs/go-public.md), `package.json` declaring `"license": "Apache-2.0"` and staying private, is `test`, pinned by a test that fails when either field is deleted. What every file of a kind must or may contain, or must be named, is this clause too, and the story stays whole, whatever schema or check the spec says reads those files. Examples: [#418 story 35](../../../docs/specs/backfill-requirements-from-the-landed-specs.md), a landed spec's front matter requiring `requirements:`, and [#418 story 4](../../../docs/specs/backfill-requirements-from-the-landed-specs.md), each requirement's file being named `NNNN-<slug>.md`, are each one `test`. Such a check makes a story clause 3 only when the story's own subject is the check, or its rule is about a change to the files, such as one never changing once it lands. A ban on what files hold isn't this line's: a later clause decides it.
2. **Code behaviour** → `test`. The story names a command's output, exit code or the files it writes; the test drives the command's entry function. Example: [#1 story 5](../../../docs/specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md), an uncaptured source reported as a job for capture, is `test`, pinned by driving `runWiki` with `lint`.
3. **Must hold every time, and a check on the files or the diff decides it, whoever writes them** → `enforcer`. The rule lives in a hook, script or lint rule rather than relying on an agent remembering it; that enforcer is tested, and `tests` names its test. Clauses decide by what is checked, never by who produces it: a story about something an agent does is clause 3 when a check on what it leaves decides it. When a rules file or skill also states the rule, or the enforcer reads it from config, a clause 1 part pins that statement or config, so changing either can't stop the enforcer holding the story unseen. Example: [#176 story 23](../../../docs/specs/pr-and-clean-up.md), `pr` pushing normally and never with `--no-verify`, is an agent's push, but a hook refuses one that skips `pre-push`: 23b is `enforcer`, pinned by the hook's tests, and 23a, the `pr` skill forbidding `--no-verify`, is `test`, clause 1. A story whose own subject is a test or check over the repo's files, run by a gate such as `npm test` or a hook and failing a change that breaks the rule, is this clause, not clause 1 or 2, even when it names a file or a command: the check it asks for is its enforcer. Example: [#267 story 10](../../../docs/specs/shrink-prose.md), `npm test` failing on an `@ts-ignore` or `Stryker disable` comment anywhere in `src/`, `scripts/` or `tests/`, is `enforcer`, pinned by that check's own tests. A test that only pins a story's artifact or a command's behaviour stays at clause 1 or 2, as does a story naming a command's output or exit code, even when that command checks files.
4. **Judgement** → `eval-only`. What remains: output that only a grader or a judge can score, such as what an agent chooses after reading a doc, rules file or skill. Only an eval case can cover it, and `tests` is empty. A story, or part of one, whose own words name an artifact and what it must contain is clause 1, never this one, whatever its "so that" says an agent does with it. That includes a rules file or skill and what it says, and a folder and what belongs in it. Example: [#176 story 12b](../../../docs/specs/pr-and-clean-up.md), the agent committing, pushing, opening the PR and turning Auto-fix on without asking again, is `eval-only`.

When the lowest matching clause holds only part of a story, split it: that clause classes the part it holds, and the clauses above class the rest, part by part, until the whole story is held. Split a story only into parts of different classes: one whose parts would all be `test`, by clauses 1 and 2, stays whole, at the first clause that matches. For example, [#1 story 19](../../../docs/specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md) splits into 19a, the rules saying ingest leaves archived pages unchanged (`test`, clause 1), and 19b, a hook blocking archive edits other than a "see newer" link (`enforcer`, clause 3).

When **What holds the stories now** isn't given, the clauses decide from the spec's text alone. Text states a story's rule only when a sentence of the spec, Implementation Decisions included, names a text and says it states this story's rule. Before classing each story, look through the whole spec for such a sentence. The story then splits, unless clause 1 already holds all of it: a clause 1 part for that statement, and the rest by the clause that holds it. For example, [#82 story 19](../../../docs/specs/story-ledger.md) asks for the ledger to stay mutable after its spec lands, and one of that spec's decisions says the specs rules file states that it is mutable, so that statement is a clause 1 part. A text named for another purpose doesn't count, nor one said only to cover the rule's topic, nor a decision that gives the rule and names no text, nor one that says what a skill, command or PR does rather than what a text says. A check holds a story only when the spec names that check, except that a check on the diff always holds a rule that a file never changes. With neither, the story stays whole: no clause 1 part for text the spec doesn't say states its rule.

## The entries

Hand back one entry per story classed, in story order, or one per part of a split story, labelled `a`, `b`, … from the lowest clause to the highest. Each entry holds:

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
