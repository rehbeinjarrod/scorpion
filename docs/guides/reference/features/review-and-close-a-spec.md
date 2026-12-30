---
type: feature
status: current
date: 2026-12-08
tags: [feature, specs]
entry-points:
  - .claude/skills/spec-review/SKILL.md
  - .claude/skills/review-ledger/SKILL.md
  - .claude/skills/classify-stories/SKILL.md
  - .claude/skills/finish-build/SKILL.md
  - .claude/settings.json PostToolUse node scripts/check.ts hook review
  - .claude/settings.json UserPromptExpansion node scripts/check.ts hook review
  - npm run specs -- check
  - npm run specs -- pinned
  - npm run specs -- closure
tests:
  - file: tests/spec-review-skill.test.ts
    name: "the skill takes a spec issue number as its argument"
  - file: tests/spec-review-skill.test.ts
    name: "the skill ends each run in exactly one outcome, findings or a closure PR"
  - file: tests/spec-review-skill.test.ts
    name: "the main session checks no reviewer's finding again and judges no row"
  - file: tests/spec-review-skill.test.ts
    name: "the main session reads the returned proof, and runs specs pinned only after a waiver changes a row"
  - file: tests/spec-review-skill.test.ts
    name: "the main session sends a coverage report it can't use back to the same reviewer once, then restores the ledger and stops"
  - file: tests/spec-review-skill.test.ts
    name: "the main session restores the ledger and stops at once when the reviewer's specs pinned exited 2"
  - file: tests/spec-review-skill.test.ts
    name: "the coverage reviewer runs specs check and specs pinned on the ledger and settles what they report, before the skill sorts the run as findings or clean"
  - file: tests/spec-review-skill.test.ts
    name: "the coverage reviewer returns the JSON its last specs pinned run printed, with its findings and rows"
  - file: tests/spec-review-skill.test.ts
    name: "done rows are listed by story, never raised, in the coverage report and in what the operator is shown"
  - file: tests/spec-review-skill.test.ts
    name: "the skill writes a waiver on an eval-only row only from a waived sub-issue, with the operator's reason, and hands the ledger on"
  - file: tests/spec-review-skill.test.ts
    name: "the skill raises and removes a waiver whose link isn't a sub-issue closed as not planned that raised its row"
  - file: tests/spec-review-skill.test.ts
    name: "the skill raises a baseline finding for every case evals stale lists, whichever spec made it stale"
  - file: tests/spec-review-skill.test.ts
    name: "the skill stops, saying why, when evals stale exits 2, and never takes that as no stale cases"
  - file: tests/spec-review-skill.test.ts
    name: "the skill puts the baseline findings in one ready-for-human sub-issue, each naming its case and hash, met once evals stale lists none of them"
  - file: tests/spec-review-skill.test.ts
    name: "a findings run never puts the ledger in the baseline sub-issue"
  - file: tests/spec-review-skill.test.ts
    name: "a findings run with only baseline findings new opens one more ready-for-agent sub-issue only to commit the ledger, and none with no ledger to hand on"
  - file: tests/spec-review-skill.test.ts
    name: "the skill skips a waived baseline finding only while its case still has the hash the finding names"
  - file: tests/spec-review-skill.test.ts
    name: "the skill matches an open baseline finding by its case, whatever the hash"
  - file: tests/spec-review-skill.test.ts
    name: "the closure PR body carries Closes #N for the spec issue"
  - file: tests/spec-review-skill.test.ts
    name: "a closed spec calls review-ledger with its landed spec and base, in place of the rest of the skill"
  - file: tests/review-ledger-skill.test.ts
    name: "it takes a landed spec and a base ref"
  - file: tests/review-ledger-skill.test.ts
    name: "it takes a list of rows from several ledgers in place of the landed spec"
  - file: tests/review-ledger-skill.test.ts
    name: "given a landed spec every row is in scope, and given rows only those are judged or changed"
  - file: tests/review-ledger-skill.test.ts
    name: "it runs specs check, then specs pinned on a landed spec's ledger or with --base given rows"
  - file: tests/review-ledger-skill.test.ts
    name: "it always runs specs check, and skips the proof only given rows and a proof result, with no row change written"
  - file: tests/review-ledger-skill.test.ts
    name: "it opens each unpinned row as a ready-for-agent issue that links the spec"
  - file: tests/committed-docs.test.ts
    name: "the clauses are applied in order, with the first match deciding"
  - file: tests/committed-docs.test.ts
    name: "the core takes, optionally, the stories to class, and hands back entries for those alone"
  - file: tests/committed-docs.test.ts
    name: "without the list, the core classes every story of the spec"
  - file: tests/finish-build-skill.test.ts
    name: "finish-build is a core: model-invocable and hidden from the operator's menu"
  - file: tests/finish-build-skill.test.ts
    name: "the root AGENTS.md names both moments to call finish-build, and repeats none of its steps"
  - file: tests/check-review-hook.test.ts
    name: "reminds the agent to call finish-build when code-review is called through the Skill tool"
  - file: tests/check-review-hook.test.ts
    name: "gives the same reminder when the code-review command is typed"
  - file: tests/specs-check.test.ts
    name: "a named test whose file is missing is a finding"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill gives the steps after the code review in order: comment-sicko, mutate, the proof, then the evals"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill lets the implementing session make exactly three edits to a row its diff breaks, in the commit that breaks it"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill runs the proof again after any later commit, except the ledger agent's own and one that only records eval results"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill hands the rows a later proof newly lists, or newly faults, to the same ledger agent, resumed, and to no agent when there are none"
  - file: tests/finish-build-skill.test.ts
    name: "the finish-build skill leaves a row red when the diff deleted its test or mutated text with no successor, and declares it in the commit message"
  - file: tests/specs-check.test.ts
    name: "a ledger matching the schema, naming tests that exist, has no findings and exits 0"
  - file: tests/specs-check.test.ts
    name: "a landed spec story with no row is a finding"
  - file: tests/specs-pinned.test.ts
    name: "a row whose tests catch its mutations has no findings and exits 0"
  - file: tests/specs-pinned.test.ts
    name: "a mutation none of the row's named tests catches is a finding"
  - file: tests/specs-pinned.test.ts
    name: "with none of a ledger, --all and --base, or more than one, prints its usage, exits 2 and makes no clone"
  - file: tests/specs-pinned-base.test.ts
    name: "lists a row the diff adds or edits, committed, uncommitted or untracked, and no other"
  - file: tests/specs-pinned-base.test.ts
    name: "lists every cause that applies to a row, each once"
  - file: tests/specs-pinned-base.test.ts
    name: "leaves a row to judge when it has any other cause, or its proof fails"
  - file: tests/specs-pinned-base.test.ts
    name: "leaves a row to judge when the statement around its mutation's text changed, though its proof passes"
  - file: tests/specs-closure.test.ts
    name: "passes a closure branch changing only specs and ADRs"
  - file: tests/specs-closure.test.ts
    name: "reports a changed requirement, a research-wiki file and a source file"
  - file: tests/specs-closure.test.ts
    name: "passes a closure branch that marks another ledger's row superseded, dropping its tests, mutation and eval case"
  - file: tests/weekly-workflow.test.ts
    name: "the pinned job covers every ledger on Node 24, and uploads its report even when it fails"
---

# Review and close a spec

## What you get

Proof that a built spec does what it asked and that tests pin its stories, then one PR that closes it. A story ledger records how each story is pinned.

## How to use it

On a clean, up-to-date `main`, run `/spec-review <issue number>`. Only the operator can start it. Fix or waive what it finds and run it again, until it opens a closure PR for you to merge. Once the spec's sub-issues name three findings runs, its run budget asks you first: it lists the open sub-issues and reviews again only on your yes. The skill holds the review's rules, and the [specs rules](../../../specs/AGENTS.md) say what a landed spec and its ledger hold.

A spec can't close while an eval case is stale. The review runs `npm run evals -- stale` ([Evaluate the skills](evaluate-the-skills.md)) on the commit it reviews and raises each case listed as a baseline finding, whichever spec made it stale, a case with no result included. They share one `ready-for-human` sub-issue, naming each case and its current hash, because recording them is your run to start. It is done once the command lists none of them on `main`. Waive a baseline finding and later reviews skip it only while the case keeps that hash. While the sub-issue is open, they skip its cases whatever their hash. When the command exits 2, the review says why and stops.

Two reviewers do the judging, in parallel. The conformance reviewer reads the code against the spec. The coverage reviewer writes the story ledger, runs `specs check` and `specs pinned` on it, and returns the proof's JSON with its report. The session you started takes both reports as they stand: it checks no finding again and runs only `specs check`, and proves the ledger itself only after a waiver of yours drops a mutation. A coverage report it can't use goes back to the same reviewer once. If the second can't be used either, or `specs pinned` couldn't run, the review restores the ledger, says why and stops.

A story that only an agent's judgement satisfies needs an eval case. The review raises each one that has none, whatever its spec. To accept the gap, close its sub-issue as not planned with a reason: the next run writes a waiver on the story's row, holding your reason and the sub-issue's link, and lists the row from then on. It writes one only from such a sub-issue, and raises and removes a waiver whose link isn't one, such as when you reopen the sub-issue. `npm test` fails on any such row, in any ledger, with no case, no waiver and no successor. The review lists `done` rows too, and never raises one.

When the review writes or changes the story ledger and finds something new, the first `ready-for-agent` sub-issue carries the ledger, so that its PR commits it. When only stale cases are new, a written or changed ledger gets one more `ready-for-agent` sub-issue, opened only to commit it.

On a closed spec, `/spec-review <issue number>` reviews its landed ledger again instead, against everything since the ledger last changed. It calls `review-ledger`, a core skill hidden from the menu, which rewrites the rows the change moves, class changes included, each with its reason, runs `specs check` and `specs pinned` on the ledger, and opens each row it leaves unpinned as a `ready-for-agent` issue. It leaves the ledger uncommitted for you.

While an agent builds a ticket, there is nothing to run. It calls `finish-build`, a core skill hidden from the menu, at two moments: when its diff breaks a ledger's row, for the edits it may make to that row, and after acting on the code review, for the steps that finish the build. The last of them runs any eval case the ticket adds or edits ([Evaluate the skills](evaluate-the-skills.md)). Two things point the agent to the skill. When `code-review` loads, called by the agent or typed by you, a hook reminds the agent to call the skill once it has acted on the review, if it is building a ticket. A `specs check` finding for a test, file or mutation text that is no longer there says to call the skill before editing the row.

After an implement, once the code review, `comment-sicko` and `mutate` are answered and the work is committed, an agent runs `npm run specs -- pinned --base origin/main` and, only when it leaves rows to judge, has one fresh agent call `review-ledger` with them and that command's JSON. It runs the command again after any later commit, except the ledger agent's own and one that only records eval results, and resumes that agent with any row newly left to judge, or with a new finding. The implementing agent itself edits a row only to follow what its diff renamed, moved or reworded, and each such row is still judged. It leaves a row whose test or mutated text its diff deleted to that agent, and declares the red `check` in the commit message.

`review-ledger` takes such a list of rows, from one or more ledgers, in place of a landed spec: it then judges and changes only those rows, proves them with `specs pinned --base`, and opens issues only for the unpinned ones among them. Handed the command's JSON for the commit it reviews as well, it runs no second proof unless it changed a row; `specs check` always runs. `review-ledger` classes each row again by calling `classify-stories`, a core skill hidden from the menu that holds the clauses and returns each story's class, and the clause that decides it, as JSON: every story of the spec, or only the ones it is given, as when `review-ledger` is given rows. Spec review's coverage reviewer, a subagent, calls `classify-stories` the same way for its classes, and builds its rows from the entries.

The checks behind it also run alone:

- `npm run specs -- check` checks every ledger against its spec and the tests it names. [Keep the repo green](keep-the-repo-green.md) runs it too.
- `npm run specs -- pinned <ledger>` breaks the code as each row describes, in a throwaway clone, and checks that the row's tests notice. `npm run specs -- pinned --all` does it for every ledger, as the weekly workflow in GitHub Actions does. `npm run specs -- pinned --base <ref>` does it for the rows of landed ledgers touched since the merge base, uncommitted work included, and lists each as JSON `judge`, with its causes: the row was added or edited, a test it names changed, code in the test's own file that it uses changed, such as a helper, a constant, a hook or a setup statement, a mutation's text no longer appears exactly once, what surrounds that text changed, or a test file it names, or a TypeScript file it mutates, can't be parsed. A row whose only cause is that shared code, and whose proof passes, is listed as `settled` instead, with nothing left to judge. A change to anything else in a file a row names, or inside a file the test imports, leaves the row out. What surrounds a mutation's text is, in a TypeScript file, each top-level statement it overlaps, and in a Markdown file, the innermost blocks it overlaps: a paragraph, a table row, a fenced block, a list item with the items nested under it, a heading, or any other block whole, such as the front matter. In any other file nothing does, so only the text going missing or becoming repeated touches the row. With none of a ledger, `--base` and `--all`, or more than one, it prints its usage, exits 2 and runs nothing.
- `npm run specs -- closure --base <ref>` checks that a closure branch lands a spec, changes only specs and ADRs, changes no landed spec, and changes another spec's ledger only by marking rows superseded. CI runs it on closure PRs.

## What you should see

- **From the review**: a conformance report, a coverage report and the stale eval cases, then either sub-issues or one closure PR, never both. The sub-issues are labelled `ready-for-agent`, except the stale cases' one, which is `ready-for-human`.
- **On a spec with three or more findings runs**: the open sub-issues and a question, review again or stop, before any reviewer starts. Stop ends the run with nothing reviewed, written, opened or closed.
- **After you merge the closure PR**: the spec and its ledger in `docs/specs/`, each story it supersedes marked with its successor, its ADRs accepted and its issue closed.
- **From each command**: JSON `findings`, and exit 1 when there are any.
