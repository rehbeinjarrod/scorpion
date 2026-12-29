---
type: feature
status: current
date: 2026-12-08
tags: [feature, tooling]
entry-points:
  - .claude/skills/pr/SKILL.md
  - .claude/skills/clean-up/SKILL.md
  - npm run temp -- sweep
tests:
  - file: tests/pr-skill.test.ts
    name: "the PR body carries Closes #N"
  - file: tests/pr-skill.test.ts
    name: "it pushes through the pre-push hook, never with --no-verify"
  - file: tests/pr-skill.test.ts
    name: "it binds the session to the PR when it isn't, then turns Auto-fix on"
  - file: tests/pr-skill.test.ts
    name: "the PR body lists each stale eval case the diff changed with its causes, from evals stale --base, on a new PR or a reused one"
  - file: tests/pr-skill.test.ts
    name: "the PR body gives, from the thread, each eval case that failed twice with both results, and why a new or edited one hasn't run, even when no case is stale"
  - file: tests/clean-up-skill.test.ts
    name: "the local branch goes once no worktree has it and step 2 showed it merged"
  - file: tests/clean-up-skill.test.ts
    name: "a ticket still open is closed with a link to the PR"
  - file: tests/clean-up-skill.test.ts
    name: "it ends by reporting what it updated, deleted, closed, left and couldn't do"
  - file: tests/temp-sweep.test.ts
    name: "removes scorpion-* folders an hour old, with what they hold, and reports them"
  - file: tests/temp-sweep.test.ts
    name: "removes a scorpion-* folder holding a read-only folder with an unopenable one inside"
  - file: tests/temp-sweep.test.ts
    name: "removes a workspace holding a sealed folder, and one holding a folder it can list but not search"
  - file: tests/temp-sweep.test.ts
    name: "leaves the permissions of a sealed folder it doesn't remove, as less than an hour old or another user's"
  - file: tests/temp-sweep.test.ts
    name: "changes nothing a link in a sealed folder it removes points to"
  - file: tests/temp-sweep.test.ts
    name: "removes workspaces an hour old, at the top of the temp folder and nested in it, and reports them"
  - file: tests/temp-sweep.test.ts
    name: "leaves a workspace where only a nested file changed within the hour"
  - file: tests/temp-sweep.test.ts
    name: "removes .scorpion-evals-* folders an hour old, and lists them by full path after the temp folder's"
  - file: tests/temp-sweep.test.ts
    name: "leaves an eval folder where only something nested changed within the hour"
  - file: tests/temp-sweep.test.ts
    name: "leaves everything else in the home folder, however old"
  - file: tests/temp-sweep.test.ts
    name: "sweeps the temp folder when the home folder can't be read, and says so"
  - file: tests/temp-sweep.test.ts
    name: "gives the used and total bytes of the temp folder's file system"
  - file: tests/temp-sweep.test.ts
    name: "reads the space after everything it removes is gone"
  - file: tests/temp-sweep.test.ts
    name: "gives the space when it couldn't remove a folder, and still exits 1"
  - file: tests/temp-sweep.test.ts
    name: "leaves the space out, and still succeeds, when the system can't give it"
  - file: tests/temp-sweep.test.ts
    name: "removes an eval folder holding a sealed run an hour old"
  - file: tests/temp-sweep.test.ts
    name: "leaves a workspace holding a sealed folder, permissions and all, when that folder or a file beside it changed within the hour"
  - file: tests/temp-sweep.test.ts
    name: "leaves an eval folder sealed when the folder in it that can't be opened changed within the hour"
  - file: tests/temp-sweep.test.ts
    name: "reports a folder it couldn't remove, removes the rest and exits 1"
  - file: tests/temp-sweep.test.ts
    name: "reports a workspace it couldn't remove, removes the rest and exits 1"
  - file: tests/temp-sweep.test.ts
    name: "reports an eval folder it couldn't remove after the temp folder's failures, and exits 1"
  - file: tests/temp-sweep.test.ts
    name: "npm run temp -- sweep sweeps the user's home folder as of now"
  - file: tests/temp-sweep.test.ts
    name: "leaves a .scorpion-evals-* folder in the temp folder"
  - file: tests/temp-sweep.test.ts
    name: "leaves a folder whose name doesn't start with scorpion-"
  - file: tests/temp-sweep.test.ts
    name: "leaves a scorpion-* folder that isn't directly in the temp folder"
  - file: tests/temp-sweep.test.ts
    name: "leaves a folder with no mark, however old"
  - file: tests/temp-sweep.test.ts
    name: "leaves an eval folder another user owns"
  - file: tests/temp-sweep.test.ts
    name: "leaves a file or symbolic link named like an eval folder, and what the link points to"
  - file: tests/temp-sweep.test.ts
    name: "says so when the home folder can be listed but not entered"
  - file: tests/temp-sweep.test.ts
    name: "npm run temp -- sweep reads the real file system"
  - file: tests/temp-sweep.test.ts
    name: "describes the home folder in its help"
  - file: tests/temp-sweep.test.ts
    name: "describes the space in its help"
  - file: tests/temp-sweep.test.ts
    name: "describes the permission change in its help"
  - file: tests/clean-up-skill.test.ts
    name: "it reports how full the temp folder is after the sweep, as the file system's figure and not the operator's quota"
  - file: tests/clean-up-skill.test.ts
    name: "starting it approves the deletions it lists and no others"
  - file: tests/specs-pinned.test.ts
    name: "changes no folder another user owns, and reports the removal that still fails"
---

# Raise a PR and clean up

## What you get

A finished ticket taken to an open PR, and everything it left behind tidied up once you have merged it.

## How to use it

1. When a ticket is built, run `/pr`. Add the ticket's number if the conversation doesn't make it clear.
2. Review the PR, and merge it once CI is green.
3. Run `/clean-up`. Add the PR's number if you are in another conversation.

Only the operator can start either skill. `/pr` pushes through the checks in [Keep the repo green](keep-the-repo-green.md).

To remove only leftover temporary folders, run `npm run temp -- sweep`. It removes the `scorpion-*` folders that killed runs left behind, and the workspaces `evals scaffold` laid ([Evaluate the skills](evaluate-the-skills.md)) anywhere under the system temp folder, once nothing in them has changed for an hour. A workspace inside a `scorpion-*` folder goes only with that folder. It also removes the `.scorpion-evals-*` folders a killed `evals run` left in your home folder, by the same hour, and touches nothing else there. A sealed folder, such as one `claude plugin eval --keep-temp` leaves, goes like any other: once the sweep has decided to remove a folder, it makes the folders in it that you own writable. It changes no permission on a folder it decides to leave, or through a symbolic link.

## What you should see

- **From `/pr`**: the URL of a PR that closes the ticket, and whether Auto-fix is on. When the work touched rows of landed ledgers, the PR body's `## Ledgers` says how many the proof settled, how many were judged, and each row change with its reason, or that no row changed ([Review and close a spec](review-and-close-a-spec.md)). When the diff made any eval cases stale, the PR body lists them under `## Stale evals`, each with its causes. Don't run them from the PR: they wait for your next batch from `main`, a run of the **Evals** workflow ([Evaluate the skills](evaluate-the-skills.md)). It leaves out every other stale case, such as one already stale on `main`, and says why when the cases couldn't be listed. The same section gives each eval case that failed twice in the build and wasn't fixed, with both results, and why any new or edited case hasn't run, even when no case is stale. `/pr` never runs an eval case itself: the build does ([Evaluate the skills](evaluate-the-skills.md)). If it stops first, it says why, such as a blocked ticket or unrelated edits.
- **From `/clean-up`**: `main` up to date, the merged branch deleted and the ticket closed, then a report that also lists anything it left and says how full the temp folder is after the sweep. It deletes nothing that holds unmerged work.
- **From the sweep**: JSON lists of the folders and workspaces it removed and those it couldn't, each by its full path, and exit 1 when there are any of those. When it can't read your home folder, it still sweeps the temp folder, and gives the reason under `unread`. `space` gives the used and total bytes of the file system holding the temp folder, read after the sweep, and is left out when the system can't give them. The figure is the file system's, not your quota on it, so your quota can run out while the folder looks half full.
