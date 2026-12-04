---
name: spec-review
description: Spec review, checking a whole spec issue against the code on main with a conformance and a coverage reviewer, then opening each new finding as a sub-issue.
disable-model-invocation: true
argument-hint: <spec issue number>
---

# Spec review

Check one whole spec, from its issue, against the code as it stands on `main`. Two fresh-context reviewers run in parallel: **conformance** (does the code do what each story and decision asks?) and **coverage** (does a deterministic test pin each story?). The run ends in exactly one outcome: **findings**, opened as sub-issues of the spec, or **clean**.

[`docs/specs/AGENTS.md`](../../../docs/specs/AGENTS.md) is the authority for the loop; where this skill and those rules disagree, the rules win. Terms follow [CONTEXT.md](../../../CONTEXT.md).

The argument is the spec issue's number. When none was given, ask for it.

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
  gh api graphql -F n=S -f query='query($n:Int!){repository(owner:"{owner}",name:"{repo}"){issue(number:$n){closedByPullRequestsReferences(first:20,includeClosedPrs:true){nodes{number title state}}}}}' --jq '.data.repository.issue.closedByPullRequestsReferences.nodes'
  ```

  with the owner and repo from `gh repo view --json owner,name`.

Sort the sub-issues into three sets:

- **Waived**: closed with `state_reason` `not_planned`. Read each one's body and comments (`gh issue view S --comments`): the operator's reason is there.
- **Open**: still open. Note what each asks for.
- **Done**: closed as `completed`, with their merged PRs. These are the reviewers' pointers.

Tell the operator the spec's title, the commit, and how many sub-issues are done, open and waived.

Done when every sub-issue is in exactly one set.

## 3. Review

Spawn the two reviewers in one message, as two `general-purpose` subagents, so they run in parallel with fresh context. Give each the same material, and only this:

- the spec issue's number, title, URL and full body, verbatim;
- the commit from step 1, and that the working tree at the repo root is that commit;
- the **done** sub-issues, each as `#S title` with its merged PRs as `PR #P title`, labelled as pointers to where to look, never as the scope;
- its brief: tell the conformance reviewer to read [`conformance.md`](conformance.md), and the coverage reviewer [`coverage.md`](coverage.md), by their absolute paths, and follow them.

Keep the waived and open sub-issues out of both prompts: each reviewer judges the code alone, and step 4 sets its findings against the tracker.

Done when both reports are back.

## 4. Sift

Set each finding, from both reports, against the tracker:

- **Waived**: a waived sub-issue already raised the same gap (same story or decision, same missing behaviour or test). Skip it, and note the sub-issue it matches.
- **Open**: an open sub-issue already carries the same work. Skip it, and note the sub-issue.
- **New**: anything else.

Match on substance, not wording. When a finding only partly overlaps a waived or open sub-issue, the part it doesn't cover is new.

Done when every finding is waived, open or new.

## 5. Report

Show the two reports side by side, each verbatim under its own heading:

```markdown
## Conformance

<the conformance report>

## Coverage

<the coverage report, its eval-only stories included>

## Already decided

- Conformance 2 → waived in #41
- Coverage 5 → open in #44
```

Keep the axes apart: no merging, deduplicating or reranking across them, and no single worst finding overall. Leave "Already decided" out when step 4 skipped nothing.

End with one line: the new findings per axis, and how many step 4 skipped.

## 6. Outcome

Take exactly one.

### Findings

When step 4 left any new finding, open each one as its own issue, then link it as a sub-issue of the spec:

```bash
gh issue create --label ready-for-agent --title "<the finding, as the work to do>" --body-file <file>
gh api --method POST repos/{owner}/{repo}/issues/N/sub_issues -F sub_issue_id=<id>
```

where `<id>` is the new issue's database id, from `gh api repos/{owner}/{repo}/issues/<new number> --jq .id`, not its number. Write the body in the repo's ticket shape:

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

Give two findings that need the same change one issue, and name both in it.

List the issues you opened, each with its number and title, and stop. Fixes go through the normal ticket flow, and the operator runs the review again once they land. The operator waives a finding by closing its sub-issue as "not planned" with a reason.

### Clean

When step 4 left no new finding, say the spec is clean at the commit, list anything step 4 skipped, and stop. A clean run changes nothing: no issue, comment, label, branch or file.
