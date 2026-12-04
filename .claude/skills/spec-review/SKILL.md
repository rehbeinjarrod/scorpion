---
name: spec-review
description: Spec review, checking a whole spec issue against the code on main with a conformance and a coverage reviewer, then either opening each new finding as a sub-issue or, when clean, opening the closure PR.
disable-model-invocation: true
argument-hint: <spec issue number>
---

# Spec review

Check one whole spec, from its issue, against the code as it stands on `main`, with a conformance and a coverage reviewer, and end in exactly one outcome. [`docs/specs/AGENTS.md`](../../../docs/specs/AGENTS.md) defines the review and its outcomes; where this skill and those rules disagree, the rules win.

The argument is the spec issue's number.

## 1. Pin `main`

Run `git fetch origin main`, then check that the checkout is on `main`, `git status --porcelain` prints nothing, and `git rev-parse HEAD` equals `git rev-parse origin/main`. When any check fails, say which, and stop: the reviewers read the working tree, so it must be exactly `main`.

Note the commit: `git rev-parse --short HEAD`. Every report and sub-issue names it.

Done when the checkout is a clean copy of `origin/main`.

## 2. Gather the spec

Fetch, for spec issue `N`:

- **The spec**: `gh issue view N --json number,title,body,state,url`. The body is the spec. When the issue is closed, say so and stop: a closed spec has had its closure.
- **Its sub-issues**: `gh api --paginate repos/{owner}/{repo}/issues/N/sub_issues --jq '.[] | {number, title, state, state_reason}'`.
- **Each sub-issue's PRs**: for each sub-issue `S`,

  ```bash
  gh api graphql -F owner='{owner}' -F repo='{repo}' -F n=S -f query='query($owner:String!,$repo:String!,$n:Int!){repository(owner:$owner,name:$repo){issue(number:$n){closedByPullRequestsReferences(first:20,includeClosedPrs:true){nodes{number title state}}}}}' --jq '.data.repository.issue.closedByPullRequestsReferences.nodes[] | select(.state == "MERGED")'
  ```

Sort the sub-issues into three sets:

- **Waived**: closed with `state_reason` `not_planned`. Read each one's body and comments (`gh issue view S --comments`): the operator's reason is there.
- **Open**: still open. Note what each asks for.
- **Done**: closed as `completed`, with their merged PRs. These are the reviewers' pointers.

Tell the operator the spec's title, the commit, and how many sub-issues are done, open and waived.

Done when every sub-issue is in exactly one set.

## 3. Review

Spawn both reviewers in one message, as two `general-purpose` subagents, so they run in parallel with fresh context. Each prompt includes:

- the spec issue's number, title, URL and full body, verbatim;
- the commit from step 1, and that the working tree at the repo root is that commit;
- the **done** sub-issues, each as `#S title` with its merged PRs as `PR #P title`, as pointers to where to look;
- its brief, below, pasted in full;
- the high-signal bar: "Flag only findings you are certain of, each one worth an issue an agent will act on. If you are not certain a finding is real, leave it out. A short report, or `No findings.`, is a good result."

Keep the waived and open sub-issues out of both prompts: each reviewer judges the code alone, and step 4 sets its findings against the tracker.

**Conformance brief**: "Judge the whole tree at this commit, not a diff, against the spec. The sub-issues and PRs point to where to look; the spec alone is the scope, and it is a slice of the requirements, so judge against the spec, not `docs/requirements/`. Landing the spec and accepting its ADRs are closure's work, after this review, so leave them out. A change made by a PR outside the pointers, such as a later spec's, answers to that spec; leave it out too. Report: (a) stories or decisions the spec asked for that are missing or partial; (b) behaviour traceable to this spec's sub-issues or PRs that the spec didn't ask for (scope creep); (c) stories or decisions that look implemented but where the implementation looks wrong. Quote the spec line for each finding, with `path:line` evidence. Change nothing. Under 400 words."

**Coverage brief**: "For each user story in the spec, find the deterministic test that would fail if the story's behaviour were removed: a test `npm test` runs, or a repo check script that fails on that behaviour. A test pins a story only when breaking the behaviour turns it red; read its assertions. Report: (a) stories no such test pins, even when the code works, quoting the story, with where its behaviour lives and the test that would pin it; (b) stories only an eval could pin, because their behaviour is what an agent does when it follows a doc, rules file or skill. Name these, but they aren't findings until an evals framework exists. When a story mixes the two, hold the part a test could pin, such as front matter or a command's output, to the test bar. Change nothing. Under 400 words."

Done when both reports are back.

## 4. Sift

Set each finding, from both reports, against the tracker:

- **Waived**: a waived sub-issue already raised the same gap (same story or decision, same missing behaviour or test). Skip it, and note the sub-issue it matches.
- **Open**: an open sub-issue already carries the same work. Skip it, and note the sub-issue.
- **New**: anything else.

Match on substance, not wording. When a finding only partly overlaps a waived or open sub-issue, the part it doesn't cover is new.

Done when every finding is waived, open or new.

## 5. Aggregate

Present the two reports under `## Conformance` and `## Coverage` headings, verbatim or lightly cleaned, the coverage report's eval-only stories included. Mark each finding step 4 skipped with the sub-issue it matches, e.g. `(waived in #41)` or `(open in #44)`.

Each axis stands alone, in its reviewer's order, so one can't mask the other: a change can pass one and fail the other.

End with a one-line summary: the new findings per axis, how many step 4 skipped, and the worst new finding within each axis, if any.

## 6. Outcome

Take exactly one. In the commands below, `N` is the spec issue's number, `<url>` its URL from step 2, and `close-spec-N` the closure branch, one per spec.

### Findings

When step 4 left any new finding, open each one as its own issue, then link it as a sub-issue of the spec:

```bash
gh issue create --label ready-for-agent --title "<the finding, as the work to do>" --body "$(cat <<'EOF'
<body>
EOF
)"
gh api --method POST repos/{owner}/{repo}/issues/N/sub_issues -F sub_issue_id=<id>
```

where `<id>` is the new issue's database id, from `gh api repos/{owner}/{repo}/issues/<new number> --jq .id`, not its number. Write the body in this shape:

```markdown
## Parent

#N

## What to build

<What is missing, partial, unasked for or wrong, or which story no test pins. Quote the spec line it traces to. Point at the code or tests involved, as paths.>

Found by spec review (<conformance | coverage>) at <commit>.

## Acceptance criteria

- [ ] <the checkable result that resolves it; for coverage, a deterministic test in `tests/` that fails when the behaviour is removed>

## Blocked by

None (can start immediately)
```

A closure PR from an earlier clean run is now stale: the spec isn't clean at this commit, so merging it would close the spec early. When `gh pr list --head close-spec-N --state open --json number --jq '.[].number'` prints a PR, close it with a comment that names the issues you opened: `gh pr close <P> --comment "<comment>"`. Its review comments stay on it, and the next clean run reads them.

List the issues you opened, each with its number and title, and any closure PR you closed, and stop. The operator runs the review again once they are fixed or waived.

### Clean

When step 4 left no new finding, open the closure PR: the single change that ends the spec. It lands the spec, accepts its ADRs and closes the issue, and touches nothing else. Never merge it and never turn on auto-merge: the operator's merge is the acceptance.

#### Find earlier closure runs

Run `git fetch origin`, then `gh pr list --head close-spec-N --state all --json number,state,url`. Note the open closure PR, if any: this run updates it rather than opening a second. When a listed PR is merged, stop and tell the operator: a merged closure PR closes the spec, so the open issue needs their look.

Done when you know whether an open closure PR exists.

#### Read rejections

An ADR is rejected when either:

- its `status` on `main` is already `rejected`; or
- the operator rejected it in a comment on any closure PR from the list: a PR comment, a review, or an inline review comment. Read all three: `gh pr view <P> --json comments,reviews` and `gh api --paginate repos/{owner}/{repo}/pulls/<P>/comments`. The operator is the account the skill runs as, from `gh api user --jq .login`. A comment rejects an ADR when it says not to accept it.

When a comment's intent is unclear, such as a question or a requested change to an ADR, ask the operator what they decided before going on. Never edit a rejected ADR: the operator moves it to `rejected` themselves, so leave it exactly as it is on `main`.

Done when you have the rejected ADRs, each with the comment or status that rejects it.

#### Pick the ADRs

List the ADRs in `docs/architecture/decisions/` whose front-matter `spec` is exactly `<url>`, quoted or not: `grep -lxF -e 'spec: <url>' -e 'spec: "<url>"' docs/architecture/decisions/*.md`. Of those:

- **Accept** each one at `status: proposed` that isn't rejected.
- **Leave out** every other one, each with its reason: rejected, with the comment, or another status, such as one already accepted.

Done when every ADR naming the spec is accepted or left out.

#### Land the spec

The file name is the spec's title in kebab-case: lowercase it, turn each run of characters other than `a`–`z` and `0`–`9` into one hyphen, and trim hyphens from both ends. When `docs/specs/<name>.md` already exists, stop and tell the operator: a landed spec never changes, so two specs can't share a title.

Start the closure branch from the pinned commit, replacing any local one: `git switch -C close-spec-N`.

Write the front matter and title, in the shape of [the spec template](../../../docs/templates/docs/spec.md):

```markdown
---
type: spec
status: built
date: <today, from `date +%F`>
issue: "<url>"
tags: [spec, <one to three lowercase kebab-case tags naming the spec's subject>]
---

# <the issue's title>

```

Then append the issue's body exactly as it stands, with Windows line endings made plain: `gh issue view N --json body --jq .body | tr -d '\r' >> docs/specs/<name>.md`. Never retype, reword or trim it: the landed spec is the issue's final text.

Done when the spec file holds the front matter, the title and the body.

#### Accept the ADRs

In each ADR to accept, change exactly two front-matter lines, in the same edit:

- `status: proposed` becomes `status: accepted`;
- the `spec` line, quoted or not, becomes `spec: ../../specs/<name>.md`.

Change nothing else in the file.

Done when every ADR to accept reads `accepted` and points at the landed spec.

#### Check

Run `node --test tests/doc-front-matter.test.ts`; it must pass. Then `git status --porcelain` must list only the new spec file and the accepted ADRs: closure touches no requirement, nothing in the research wiki and no other file. When either check fails, fix the closure's own edits. Never change another file to make a check pass. When you can't fix them, discard the closure with `git switch --discard-changes main`, `rm -f docs/specs/<name>.md` and `git branch -D close-spec-N`, so `main` is left clean, tell the operator what failed, and stop.

Done when the test passes and only the closure's files changed.

#### Push

Commit the spec file and the accepted ADRs as `Close spec #N: <title>`.

When an earlier run's branch is on `origin`, check `git log --oneline origin/main..origin/close-spec-N` shows only a `Close spec #N` commit. When it shows anything else, someone else pushed to it: stop, tell the operator, and leave the branch as it is. Otherwise replace it: `git push --force-with-lease -u origin close-spec-N`.

Done when `origin/close-spec-N` holds the one closure commit.

#### Open the PR

Write the PR body in this shape:

```markdown
Closes #N

Closure of spec #N, <title>. Spec review was clean at <commit>.

- **Lands the spec** as `docs/specs/<name>.md`.
- **Accepts** <each ADR as a link to its file, or "no ADRs">.
- **Leaves out** <each ADR left out, with its reason and a link to the rejecting comment, or "nothing">.

Merging this PR accepts the spec and the ADRs above. To reject an ADR, leave a review comment saying so, then run spec review again.
```

With no open closure PR, open one: `gh pr create --base main --head close-spec-N --title "Close spec #N: <title>" --body "<body>"`. With one open, update it in place: `gh pr edit <P> --title "Close spec #N: <title>" --body "<body>"`.

Switch back with `git switch main`, give the operator the PR's URL with the ADRs accepted and left out, and stop.
