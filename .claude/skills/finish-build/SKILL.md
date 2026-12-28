---
name: finish-build
description: Build finishing, the steps a session building a ticket calls on once it has acted on the code review, to clean up comments, check mutants, prove the story ledgers and run new eval cases, and, whenever its diff breaks a story ledger's row, the edits it may make to that row.
user-invocable: false
---

# Finish a build

Call this skill at two moments while you build a ticket: when your diff breaks a story ledger's row, and after acting on the code review. The first section holds whenever a row breaks, during the later steps too.

## When your diff breaks a ledger's row

When your diff breaks a story ledger's row, make any of these edits that fits, in the same commit, so `check` stays green:

- The name and file of a test your diff renamed or moved.
- The file of mutation text your diff moved word for word.
- Mutation text your diff reworded, and its replacement where that repeats the old words.

Change nothing else in a row. The proof below lists every row you edit under `judge`, so it is still judged.

When your diff deleted a test a row names, or the text it mutates, and nothing takes its place, leave the row for the agent that judges the proof. Say in the commit message that `check` is red and which rows cause it.

## After acting on the code review

Take these steps in order. Skip one whose condition your ticket doesn't meet.

When your ticket changed code in `src/`, `scripts/` or `tests/`, spawn `pstack:comment-sicko` on your diff, after acting on the code review and before `mutate`. No comment in this repo defines a public API contract. Undo any change it makes that isn't to a comment, restore a comment only with proof that one of `comment-sicko`'s own exceptions applies, and reject a flag only when it is factually wrong, with the reason in your final message. Fix what it flags within your diff, and add a test or type for behaviour that only a deleted comment stated. When pstack isn't installed, say so in your final message and carry on.

When your ticket changed `src/` outside `src/schemas/`, run `npm run mutate -- --base origin/main` once, after acting on the code review and before the proof. For each survivor it lists, kill it with a test, simplify the code, or give the reason it stays in your final message. Don't run it again to check those answers: a survivor they introduce is left to a later run of the whole scope.

After acting on the code review, `comment-sicko` and `mutate`, commit your work, then run the **proof**, `npm run specs -- pinned --base origin/main`. When it lists any row under `judge`, spawn one fresh `general-purpose` agent, not a fork, so your context doesn't shape its judgement, and have it call the `review-ledger` skill with all of those rows, the proof's JSON and `origin/main` as the base. Put the JSON your run printed in its prompt, and don't run the proof again to get it. Commit what it hands back. When `judge` is empty, start no agent. Never repair a finding of the proof yourself, such as by re-pinning its row: leave it to that agent. In your final message, say how many rows were settled and how many judged, counting each row once across every proof, and give each row change with its reason.

Run the proof again after any later commit, except the ledger agent's own and one that only records eval results. When it lists a row under `judge` that no earlier proof did, or a new `proof-finding` on one already judged, resume the same ledger agent with those rows and the new JSON, or start one as above if none has run. When it lists neither, start and resume no agent.

When your ticket adds or edits an eval case, run it on your branch as the last step of the build, after the proof and any ledger agent, without asking the operator. Pick the cases from the causes `npm run evals -- stale --base origin/main` gives under `changed`: a new case has the cause `new case`, and an edited one has its own folder among its causes. With neither, run no evals. Otherwise run `npm run evals -- run --stale --base origin/main` with a `--case` glob for each new case's skill, such as `--case 'pr/*'`, and one for each edited case, such as `--case pr/<case>`. A new case brings every stale case of its skill into the run with it, the older ones included. Leave every other stale case for the PR to list. Commit the results in `evals/ledger.json` on the ticket's branch.

The build isn't finished until each new case has a `pass` verdict, so fix one that fails. Repeat the run for a case it lists under `rerun`, which has no result. Run an existing case that fails once more, by `--case` without `--stale`. If it fails again, fix it, or give both results in your final message. When a regressed case leads to a fix, commit it, then repeat the same eval run, still as the last step.

When the machine can't run evals, such as with no token or a failing canary, say in your final message which cases haven't run and why, and finish the build.
