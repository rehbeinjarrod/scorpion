---
type: spec
status: built
date: 2026-12-07
issue: "https://github.com/rehbeinjarrod/scorpion/issues/176"
requirements:
  - ../requirements/0012-a-finished-ticket-is-carried-to-a-pr-and-tidied-after-merge.md
  - ../requirements/0021-runs-leave-no-residue.md
  - ../requirements/0031-commands-are-machine-readable.md
  - ../requirements/0035-work-in-flight-lives-in-the-issue-tracker.md
tags: [spec, pull-requests, clean-up, temp-folders]
---

# PR and clean-up

## Problem Statement

Once a ticket is implemented, the operator still carries it to `main` by hand, and nothing tidies up after it:

- **Raising the PR is typed out each time.** The operator types "pr autofix" and relies on the agent to push, link the ticket and turn Auto-fix on the same way every time.
- **Nothing closes out a merged ticket.** Updating local `main`, deleting the merged branch and checking that the ticket closed are manual steps, so they get skipped.
- **Test runs fill the temp folder.** Tests create `scorpion-*` folders and never remove them. One `npm run check` leaves 232 folders, about 20 MB, and `check` runs at the end of agent turns and on every push. Within three days about 35,000 folders, 1.3 GB, had built up. They left so little of the operator's `/tmp` quota that tests failed with a disk quota error, and the `Stop` hook blocked a turn over a change that was fine.

## Solution

Two repo skills, started only by the operator, either side of the operator's merge:

1. **`pr`** follows an implement. It takes the ticket named in the thread, gets the work onto a ticket branch, pushes it, opens the PR that closes the ticket, and turns Auto-fix on.
2. **`clean-up`** follows the merge. It updates local `main`, deletes the merged branch, checks that the ticket closed, and sweeps leftover temp folders.

The temp folders are also fixed at their source: every test removes the folders it creates, and a test stops a new one from leaking. The sweep is then only for what a killed run leaves behind.

## User Stories

### Tests that clean up after themselves

1. As the operator, I want every temporary folder a test creates removed when that test ends, so that running `check` doesn't fill my temp folder.
2. As the operator, I want the folder removed when the test fails as well as when it passes, so that a red run leaks nothing either.
3. As an agent writing a test, I want one shared helper that creates a temporary folder and registers its removal, so that I can't forget the clean-up.
4. As the operator, I want a test that fails when any test file other than that helper creates a temporary folder directly, so that the leak can't come back.

### Sweeping leftover temp folders

5. As the operator, I want a command that removes leftover `scorpion-*` folders from the system temp folder, so that what a killed test run leaves behind doesn't build up.
6. As the operator, I want the sweep to remove only folders directly in the temp folder whose names start with `scorpion-`, so that Claude's own temp files and every other program's are never touched.
7. As the operator, I want the sweep to remove only folders I own, so that another user's files on the machine are never touched.
8. As the operator, I want the sweep to leave any folder less than an hour old, so that a test run in progress in another session isn't broken.
9. As the operator, I want the sweep to leave files and symbolic links alone, even ones with a matching name, so that it never deletes through a link.
10. As an agent, I want the sweep to report as JSON which folders it removed and which it couldn't, and to exit 1 when it couldn't remove one, so that I can report the result without guessing.

### Starting `pr`

11. As the operator, I want `pr` to be a repo skill only I can start, so that no agent publishes work on its own until evals cover it.
12. As the operator, I want running `pr` to count as my approval to commit, push, open the PR and turn Auto-fix on, so that it doesn't ask me again for each.
13. As the operator, I want `pr` to take the ticket from the thread, normally the number the implement was started with, so that I don't have to repeat it.
14. As the operator, I want `pr` to stop, changing nothing, when the thread names no ticket, so that no PR is opened without one.
15. As the operator, I want `pr` to stop, changing nothing, when the named ticket is closed or has an open blocker, so that work isn't raised out of order.
16. As the operator, I want `pr` to stop and ask me to name the ticket when the thread names more than one that could fit, so that the PR never closes the wrong one.

### Getting the work onto a ticket branch

17. As the operator, I want `pr` to stop when there is no work, meaning no uncommitted edits and no commits ahead of `origin/main`, so that it fails fast instead of opening an empty PR.
18. As the operator, I want work sitting on `main` moved to a new ticket branch, both unpushed commits and uncommitted edits, so that I don't have to untangle it first.
19. As the operator, I want local `main` put back to `origin/main` once its commits are safe on the ticket branch, so that `main` only ever holds merged work.
20. As the operator, I want uncommitted edits committed on the ticket branch, so that the PR carries all of the ticket's work.
21. As the operator, I want `pr` to stop and list any edits that clearly don't belong to the ticket, before it commits anything, so that unrelated work isn't swept into the PR.
22. As the operator, I want the new branch given a short, descriptive kebab-case name with no ticket number, so that it matches the repo's existing branches.

### Raising the PR

23. As the operator, I want `pr` to push normally and never with `--no-verify`, so that the `pre-push` hook still runs `check` and a red push is aborted.
24. As the operator, I want the PR body to carry `Closes #N` for the ticket, so that my merge closes it and `clean-up` can find it.
25. As the operator, I want `pr` to reuse the branch's open PR when there is one, so that running it twice doesn't open a second.
26. As the operator, I want `pr` to turn Auto-fix on for the PR, so that CI failures, merge conflicts and review comments wake the session.
27. As the operator, I want `pr` to still open the PR where Auto-fix isn't available, such as a plain terminal, and to say plainly that it's off, so that I'm not left believing it's being watched.
28. As the operator, I want `pr` never to poll CI itself, so that Auto-fix is the only thing watching.
29. As the operator, I want `pr` never to merge or turn on auto-merge, so that the merge stays mine.

### Starting `clean-up`

30. As the operator, I want `clean-up` to be a repo skill only I can start, so that no agent deletes branches on its own until evals cover it.
31. As the operator, I want running `clean-up` to count as my approval for the deletions this spec lists and no others, so that it doesn't ask me again for each.
32. As the operator, I want `clean-up` to stop, changing nothing, when the PR is still open or was closed without merging, so that unmerged work is never deleted.
33. As the operator, I want `clean-up` to stop, changing nothing, when the checkout has uncommitted changes, so that work I've started since is safe.
34. As the operator, I want `clean-up` to stop, changing nothing, when the local branch has commits the PR didn't merge, so that they aren't lost.

### Closing out the ticket

35. As the operator, I want local `main` updated from `origin/main` by fast-forward only, so that my next ticket starts from the merged code.
36. As the operator, I want `clean-up` to leave me on my current branch when it isn't the merged one, and still update `main`, so that it doesn't interrupt what I've moved on to.
37. As the operator, I want the merged PR's branch deleted locally, and on the remote when it's still there, so that finished branches don't pile up.
38. As the operator, I want the merged branch's worktree removed when it has no uncommitted changes, and otherwise left and reported, so that finished worktrees go without losing work.
39. As the operator, I want other stale branches listed and not deleted, so that I decide about each.
40. As the operator, I want `clean-up` to check that the ticket the PR names is closed, and to close it with a link to the PR if GitHub didn't, so that the tracker matches `main`.
41. As the operator, I want `clean-up` never to close the parent spec, so that only a closure ends a spec.
42. As the operator, I want `clean-up` to run the temp-folder sweep, so that leftovers go with the ticket.
43. As the operator, I want `clean-up` to end by reporting what it updated, deleted, closed, left and couldn't do, so that I can see the ticket is closed out.

### Docs

44. As an agent, I want **Ticket** defined in the glossary, so that the skills and I use one word for the issue a PR closes.
45. As an agent, I want the sweep command in the commands table in the root `AGENTS.md`, so that I can find it.

## Implementation Decisions

- **No requirement and no ADR.** This is tooling for building the repo, and all of it is cheap to reverse.
- **Names.** The skills are `pr` and `clean-up`, both repo skills. `ship` is out because Claude Code reserves it: where the built-in `/ship` is available, a repo skill of that name doesn't load. `land` is out because in the glossary a spec lands at its closure.
- **Operator-only.** Both skills set `disable-model-invocation: true`, as `spec-review` does.
- **Temp-folder helper.** One shared test helper creates a `scorpion-*` folder and registers its removal with the test runner. Every existing direct creation in the tests and their helpers moves to it. No test's assertions change. A folder shared by several tests is removed after the last of them.
- **Sweep command.** `npm run temp -- sweep`, built like the repo's other commands: a library with an entry function, `runTemp`, that returns its output and exit code, and a thin script. The temp folder and the current time are inputs to the entry function, defaulting to the system's. A folder's age is taken from its modification time. A folder that disappears during the sweep counts as already gone, not as a failure.
- **Finding the ticket.** A number passed to `pr` is part of the thread, so `/pr 168` works. A ticket is blocked when GitHub's native issue dependencies report an open blocker, as the issue tracker guide describes.
- **`pr` checks before it changes.** Every check that can stop it, on the ticket, the work and unrelated edits, runs before the first commit, branch or push.
- **`pr` doesn't review or run `check`.** Implement and its code review come first, and the `pre-push` hook runs `check`.
- **Auto-fix** is a switch in the Claude desktop app, reached through the app's PR tools, not a GitHub setting. `pr` confirms that the session is bound to the PR, binds it if not, then turns Auto-fix on.
- **`clean-up` finds the PR** from its argument when given one, and otherwise from the thread or the current branch. It finds the ticket from the PR's `Closes #N`. An older PR with no ticket is still cleaned up, and the report says it had none.
- **Deciding that a branch is merged.** The PR's state on GitHub says it merged. The local branch is safe to delete when its tip is the PR's final head commit or an ancestor of it, which also holds for a squash merge. The remote branch is deleted only when its tip is the PR's final head commit.
- **A worktree can't remove itself.** When `clean-up` runs inside the merged branch's own worktree, it leaves the worktree and its branch, and reports both.

## Testing Decisions

- Tests assert only on external behaviour: a command's output, exit code and resulting files, or committed text read in place.
- **Seam 1 (new): `runTemp` against a temporary folder standing in for the system temp folder.** It removes an old `scorpion-*` folder. It leaves a recent one, one with another prefix, a nested one, a file and a symbolic link. It reports what it removed and what it couldn't, with the matching exit code. Ownership can't be set up without a second user, so the current user is an input too, and a test passes a different one. Prior art: the `specs check` and `docs check` tests.
- **Seam 2 (existing): committed text read in place.**
  - The guard: no test file but the helper creates a temporary folder directly.
  - Both skills' operator-only front matter, and the rules that stop them or limit what they change.
  - The glossary entry and the commands table row.
  - Prior art: the `spec-review` skill tests, the wiki skills tests and the committed docs tests.
- **The helper** is tested by running a small passing test and a small failing test in a child process, and asserting that neither leaves its folder behind.
- **What the agent does with the skills' text** is eval-only until evals exist.

## Out of Scope

- Merging, auto-merge, and anything between opening the PR and the merge beyond turning Auto-fix on.
- Agents starting either skill: later, once evals cover them and the flow is automated.
- PRs without a ticket, and closure PRs, which `spec-review` opens itself.
- Deleting stale branches other than the merged PR's.
- Cleaning up Claude's own temp files, or anything else not named `scorpion-*`.
- Shipping either skill in the plugin.

## Further Notes

- Rollout, one ticket each, in order:
  1. **Temp folders and the glossary**: stories 1–10, 44 and 45. The glossary change is built here, on a clean worktree, so that it doesn't mix with other work.
  2. **`pr`**: stories 11–29.
  3. **`clean-up`**: stories 30–43. It needs the sweep from the first ticket.
- The glossary entry, under "Building the product":
  > **Ticket**: An issue sized for one agent session to build, usually a sub-issue of a spec. Its PR closes it.
- The glossary already lists "ticket" as a word to avoid for a requirement. That stays right: a ticket isn't a requirement.
- [Widen](https://github.com/rehbeinjarrod/scorpion/issues/161) is being built at the same time. Its remaining tickets also touch the toolchain tests and the commands table, so expect small merge conflicts.
- Sources: [Claude Code commands](https://code.claude.com/docs/en/commands) and [skills](https://code.claude.com/docs/en/skills).

