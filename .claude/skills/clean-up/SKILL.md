---
name: clean-up
description: Close out a merged ticket, updating local main, deleting the merged branch, checking that the ticket closed and sweeping up the temp and eval folders.
disable-model-invocation: true
argument-hint: "[PR number]"
---

# Clean-up

Close out one ticket after the operator has merged its PR.

Starting this skill is the operator's approval for these deletions and no others: the merged PR's branch, locally and on the remote, that branch's worktree, the temp folders the sweep removes, and the eval folders it finds in the home folder, `~/.scorpion-evals-*`. It also approves closing the PR's ticket. Do each without asking again.

Steps 1 and 2 only check: a stop in either leaves every file, branch, worktree and issue as it was. To **stop** is to tell the operator why and end there. From step 3 on, when a command fails or refuses, leave that item as it is, note the output for the report and carry on with the next item; never retry it with force.

## 1. Find the merged PR

A number passed to this skill names the PR outright. Otherwise it is the PR this thread raised, or else the current branch's, from `gh pr list --head <current branch> --state all --json number,title,state`.

- **No PR**: none of these gives one, so stop.
- **Several that could fit**: stop and ask the operator which one.

With the PR as `P`, read it:

```bash
gh pr view P --json number,title,url,state,body,baseRefName,headRefName,headRefOid
```

Below, `<branch>` is its `headRefName` and `<head>` its `headRefOid`, the PR's final head commit.

- **Not merged**: `state` is `OPEN`, or `CLOSED`, which means closed without merging, so stop.
- **Not into `main`**: `baseRefName` is another branch, so the work may not be on `main` yet, so stop.

Done when `P` is one PR, merged into `main`.

## 2. Check that no work can be lost

Run `git fetch origin`, then `git fetch origin refs/pull/P/head`, which brings in `<head>` even when the remote branch is gone. Read `git status --porcelain`, `git branch --show-current` and `git worktree list --porcelain`. When `git branch --list <branch>` prints the local branch, check its tip:

```bash
git merge-base --is-ancestor refs/heads/<branch> <head>
```

It exits 0 when the tip is `<head>` or an ancestor of it. That holds for a squash merge too, where the branch's commits never reach `main`.

- **Uncommitted changes**: `git status --porcelain` prints anything, so stop and list them, whichever branch this checkout is on.
- **Unmerged commits**: the command exits 1, so the local branch's tip is neither `<head>` nor an ancestor of it, so stop and list the commits from `git log --oneline <head>..refs/heads/<branch>`.
- **Can't tell**: a fetch fails, or the command exits with anything else, so stop and report the output.

Done when this checkout is clean, and the local branch is gone already or holds only commits the PR merged.

## 3. Update `main`

Bring local `main` up to `origin/main`, by fast-forward only. What to run depends on the branch this checkout is on:

- **On `main`**: `git merge --ff-only origin/main`.
- **On `<branch>`, in the main checkout**, the first entry of `git worktree list`: `git switch main && git merge --ff-only origin/main`. The `&&` matters: after a refused switch, the merge would move `<branch>` instead. When git refuses the switch because another worktree has `main` checked out, update it there with `git -C <that worktree> merge --ff-only origin/main`.
- **On any other branch**, on no branch, or on `<branch>` in a linked worktree: stay on it. Run `git fetch origin main:main`, which only fast-forwards. When another worktree has `main` checked out, git refuses that, so run `git -C <that worktree> merge --ff-only origin/main` instead.

Done when `git rev-parse main origin/main` prints one commit twice, or you know why `main` was left.

## 4. Delete the merged branch

Start with the worktree that has `<branch>` checked out, if `git worktree list --porcelain` still shows one:

- **In this worktree**: this checkout is a linked worktree on `<branch>`, and it can't remove itself: leave the worktree and its local branch, and report both.
- **In another worktree**: read `git -C <path> status --porcelain --untracked-files=all` and `git -C <path> status --porcelain --ignored --untracked-files=all -- docs/research`. The second finds research, which git ignores, so `git worktree remove` would delete it without a word. When both print nothing, run `git worktree remove <path>`. When either prints anything, the worktree has uncommitted changes: leave the worktree and its branch, and report both.
- **In the main checkout**, still, because this skill runs in a linked worktree or the switch in step 3 failed: leave the local branch, and report it.

When no worktree has the branch any more, delete it locally with `git branch -D <branch>`. Step 2 showed that its commits are merged; `-d` can refuse after a squash merge.

Delete the remote branch only when its tip is `<head>`, whatever happened to the local one. Read the tip with `git ls-remote origin refs/heads/<branch>`: when it prints nothing, the branch is gone already, and when it prints another commit, leave the branch and report it. Otherwise run:

```bash
git push --force-with-lease=<branch>:<head> origin :refs/heads/<branch>
```

The lease makes the remote refuse if the tip has moved since. Give the push time for the `pre-push` hook to run the whole check, and always go through the hook.

Done when the worktree, the local branch and the remote branch are each gone, or you know why they were left.

## 5. List other stale branches

A stale branch is any branch but `main`, `<branch>` and the one this checkout is on, local or on the remote, that has no open PR and either is merged into `origin/main` or was the head of a merged or closed PR. Find them from:

- `git branch --format='%(refname:short)'` and `git ls-remote --heads origin`, for every branch;
- `git branch --merged origin/main` and `git branch -r --merged origin/main`, for the merged ones;
- `gh pr list --state all --limit 1000 --json number,state,headRefName`, for their PRs.

List them for the report and never delete one: the operator decides about each.

Done when every local and remote branch is either on the list or known not to be stale.

## 6. Check the ticket

The ticket is the issue the PR's body names with `Closes #N`. An issue it only mentions, such as the parent spec in "Part of #M", isn't the ticket. Read the ticket with `gh issue view N --json title,body,state`, and its sub-issues with `gh api repos/{owner}/{repo}/issues/N --jq .sub_issues_summary.total`.

- **No ticket**: the body closes no issue, as in some older PRs, so carry on with the rest of the clean-up, and say in the report that the PR had none.
- **A spec**: the issue has user stories or sub-issues of its own, so never close it, even when it's open: only a closure ends a spec. Report its state.
- **Closed already**: GitHub closed it at the merge, so there is nothing to do.
- **Still open**: close it with a link to the PR: `gh issue close N --comment "Built in <PR url>, which is merged."`

Done when the ticket is closed, or you know why there is none to close.

## 7. Sweep up the temp and eval folders

Run `npm run temp -- sweep`. It also removes the eval folders killed runs left in the home folder. It prints as JSON the folders it removed and those it couldn't, and exits 1 when there are any of those. `unread` gives the reason when it couldn't read the home folder. `space` gives the used and total bytes of the file system holding the temp folder, read after the sweep, and is missing when the system can't give them.

Done when you have its output.

## 8. Report

Tell the operator, leaving out a line with nothing to say:

- **Updated**: local `main`, with the commit it's now at, and the branch this checkout is on.
- **Deleted**: the local branch, the remote branch and the worktree, each by name, and how many temp folders and how many eval folders.
- **Temp folder**: how full it is after the sweep, from `space`, as used of total and a percentage. Say that the figure is the file system's, not the operator's quota on it, so the quota can run out first.
- **Closed**: the ticket, and whether GitHub or this run closed it, or that the PR had none.
- **Left**: any worktree or branch left in place, with the reason, and the other stale branches.
- **Couldn't do**: each command that failed or refused, with its output, each folder the sweep couldn't remove, with its reason, and the home folder when the sweep couldn't read it.
