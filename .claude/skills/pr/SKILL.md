---
name: pr
description: Raise a ticket's PR after an implement, getting the work onto a ticket branch, pushing it, opening the PR that closes the ticket and turning Auto-fix on.
disable-model-invocation: true
argument-hint: "[ticket number]"
---

# PR

Take one ticket's finished work from this checkout to an open PR that closes the ticket, with Auto-fix on. The implement and its code review came first, and the `pre-push` hook runs `npm run check`, so this skill does neither. Never run `mutate` here either: the implement did, or the PR says it didn't. Never run an eval case here either: the PR reports what the build said of them.

Starting this skill is the operator's approval to commit, push, open the PR and turn Auto-fix on, for this ticket: do each without asking again.

Steps 1 and 2 only check: a stop in either leaves every file, commit and branch as it was. To **stop** is to tell the operator why and end there.

## 1. Find the ticket

The ticket is the issue this thread built, normally the number the implement was started with. A number passed to this skill names the ticket outright. Issues the thread only mentions, such as the parent spec or a blocker, don't count.

- **No ticket**: the thread names none, so stop.
- **Several that could fit**: stop and ask the operator which one.

With the ticket as `N`, read it with `gh issue view N --json title,body,comments`, and its state with:

```bash
gh api repos/{owner}/{repo}/issues/N --jq '{state, blocked_by: .issue_dependencies_summary.blocked_by, is_pr: (.pull_request != null), sub_issues: .sub_issues_summary.total}'
```

- **Not a ticket**: `is_pr` is true, or the issue is a spec, with user stories or sub-issues of its own, which only a closure closes, so stop.
- **Closed**: `state` is `closed`, so stop.
- **Blocked**: `blocked_by` is above 0, which counts open blockers only, so stop and name them, from `gh api repos/{owner}/{repo}/issues/N/dependencies/blocked_by --jq '.[] | select(.state == "open") | {number, title}'`.

Done when `N` is one open, unblocked ticket.

## 2. Check the work

Run `git fetch origin`, then read all of the work:

- the current branch: `git branch --show-current`;
- uncommitted edits: `git status --porcelain --untracked-files=all`, `git diff HEAD`, and the content of each untracked file;
- commits ahead of `origin/main`: `git log origin/main..HEAD`, and their changes, `git diff origin/main...HEAD`;
- on a branch other than `main`, its open PR: `gh pr list --head <branch> --state open --json number,url,body`.

Then set it against the ticket:

- **No work**: there are no uncommitted edits and no commits ahead of `origin/main`, so stop.
- **Unrelated edits**: some edits, uncommitted or in those commits, clearly don't belong to the ticket, so stop and list them by path or commit. An edit that plausibly serves the ticket, such as a doc or test beside its code, belongs.
- **Another ticket's PR**: the branch's open PR closes a different issue, so stop and name both.

Done when every changed file and commit is accounted for as the ticket's.

## 3. Get onto the ticket branch

On `main`, or on no branch, create the ticket branch where you stand with `git switch -c <branch>`, which carries both the unpushed commits and the uncommitted edits. Give it a short, descriptive kebab-case name with no ticket number, such as `temp-folder-clean-up`, that no local or remote branch has. On any other branch, that branch is the ticket branch: stay on it.

Commit every uncommitted edit, untracked files included, on the ticket branch, with a message that says what the change does, in the style of `git log`.

Whichever branch the work started on, put local `main` back to `origin/main`, now that the ticket branch holds its commits:

```bash
git merge-base --is-ancestor main HEAD && git branch -f main origin/main
```

When the first command fails, `main` holds commits the ticket branch doesn't; when the second does, another worktree has `main` checked out. Either way leave `main` as it is, and say so in the report.

Done when `git status --porcelain` prints nothing on the ticket branch, and `git rev-parse main origin/main` prints one commit twice or you know why `main` was left.

## 4. Push

Run `git push -u origin HEAD`, with time for the `pre-push` hook to run the whole check. Always push through the hook, never with `--no-verify`, and never force.

When the hook aborts the push, fix what the ticket's work broke, commit the fix on the ticket branch and push again. When the failure isn't the ticket's, or the remote rejects the push, stop and report the output.

Done when `git rev-parse HEAD @{u}` prints one commit twice.

## 5. Open the PR

When step 2 found an open PR for the branch, reuse it: when its body lacks `Closes #N`, add that line with `gh pr edit` and keep the rest of the body. When it needs any section below, `## Ledgers`, `## Survivors` or `## Stale evals`, add or update it, and remove one it no longer needs.

Otherwise open one, titled with what the change does:

```bash
gh pr create --base main --title "<title>" --body-file - <<'EOF'
<body>
EOF
```

Write the body in this shape:

```markdown
Closes #N. Part of #<parent spec> (<the stories it covers>).

<What is different once this merges, then a bullet per part of the change.>

## Testing

<What was run, and what it showed.>

## Ledgers

<How many touched rows the proof settled and how many were judged, or were left with none judged. Once every row is settled or judged, then either that no row changed, and nothing more, or each row change with its reason, under its ledger.>

## Survivors

<The survivors that remain, each with its reason, and those killed or simplified away.>

## Stale evals

<That these cases wait for the operator's next batch from `main`, then each stale case this diff changed, one per line, with its causes. Then, from the thread, each case that failed twice and wasn't fixed, with both results, and why any new or edited case hasn't run.>
```

Leave out the "Part of" sentence when the ticket has no parent spec. `Closes` names the ticket alone, never the parent spec.

`## Ledgers` is for work after which `npm run specs -- pinned --base origin/main` listed a row under `settled` or `judge`; leave it out otherwise. Fill it from the JSON of the implement's run, the one before the `review-ledger` agent started, and that agent's report: say how many rows the proof settled, the length of `settled`, and how many the agent judged, the length of `judge`. Then:

- **Every row was settled or judged, and none changed**: the whole section is "The proof settled <count> touched rows and <count> were judged. No row changed." Name no ledger, story or row in it, even in brackets after a count.
- **Every row was settled or judged, and some changed**: give each row change with its reason, class changes included, under its ledger, and name no other ledger.
- **Rows were left to judge and the thread has no report from that agent**: say how many were left and that none was judged. Don't make a report up, or say that no row changed.

When the thread has no run of the command, or only one that exited 2, leave the section out and say so in step 7's report.

`## Survivors` is for work that changed `src/` outside `src/schemas/`; leave it out otherwise. Fill it from what the thread says about the implement's one `mutate` run:

- **It ran**: list each survivor that remains, with its file, line, original and replacement, and the reason the thread gives for it, or say that none remain. Then say which were killed or simplified away. Code changed only to answer survivors doesn't make the run stale. Say so when a survivor has no reason; don't make one up.
- **It never ran**, or code in scope changed after it for another reason: say that `mutate` was needed but not run.

Fill `## Stale evals` from `npm run evals -- stale --base origin/main`, run on the ticket branch after step 4's push: list the `case` path of each entry in its `changed` array, with every one of its `causes`, and say that they wait for the operator's next batch from `main`. Name none of the cases in its `other` array anywhere in the body: the command can't tie them to this diff. When `changed` is empty, say nothing of the next batch. When the command exits 2, say in the section that the stale cases couldn't be listed, and why. List them only: running them is the operator's.

Then add to the section what the thread says of the build's own eval run, even when `changed` is empty:

- **A case that failed twice and wasn't fixed**: its path, with both results.
- **A new or edited case that hasn't run**: its path, and why, on its own line above when it is listed there. Don't make a reason up: when the thread gives none, say so.

When `changed` is empty and the thread gives no such case, leave the section out, whatever `other` holds.

Done when the branch has exactly one open PR and its body carries `Closes #N`.

## 6. Turn Auto-fix on

Auto-fix is a switch in the Claude desktop app, not a GitHub setting. Reach it through the app's PR tools, loading them with ToolSearch when they are deferred:

1. `mcp__ccd_pr__get_status` says whether this session is bound to the PR.
2. When it isn't, bind it: `mcp__ccd_pr__bind_pr` with the PR's URL.
3. Turn Auto-fix on: `mcp__ccd_pr__set_monitor` with the PR's URL and `auto_fix: true`.

When Auto-fix isn't available, because the session has no such tools, as in a plain terminal, or because a call is refused, leave the PR open and say plainly that Auto-fix is off and nothing is watching the PR.

Done when `get_status` shows `auto_fix` on, or you know why it's off.

## 7. Report

Tell the operator the PR's URL and whether it's new or reused, the ticket it closes, the branch, whether local `main` was put back, any fix made because the hook aborted the push, whether `specs pinned --base` never ran or exited 2, and whether Auto-fix is on or off, with the reason when it's off.

Then end the turn. Never poll CI, merge the PR or turn on auto-merge: Auto-fix is the only thing watching, and the merge is the operator's.
