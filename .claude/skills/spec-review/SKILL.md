---
name: spec-review
description: Spec review, checking a whole spec issue against the code on main with a conformance and a coverage reviewer, writing the spec's story ledger, then either opening the new findings as sub-issues grouped by spec subsection and axis or, when clean, opening the closure PR.
disable-model-invocation: true
argument-hint: <spec issue number>
---

# Spec review

Check one whole spec, from its issue, against the code as it stands on `main`, using its sub-issues and PRs only as pointers, with a conformance and a coverage reviewer, and end in exactly one outcome. The reviewers judge, and you do only mechanical work with their reports. The coverage reviewer owns the spec's story ledger, its proof included: it classes the stories by calling the `classify-stories` skill, and follows [the ledger's rules](../review-ledger/references/ledger.md), from the `review-ledger` skill, on what a row holds, when a mutation is fair and how to settle what the check and the proof report.

The argument is the spec issue's number.

## 1. Pin `main`

Run `git fetch origin main`, then check that the checkout is on `main`, `git status --porcelain` prints nothing, and `git rev-parse HEAD` equals `git rev-parse origin/main`. When any check fails, say which, and stop: the reviewers read the working tree, so it must be exactly `main`.

Note the commit: `git rev-parse --short HEAD`. Every report and sub-issue names it.

Done when the checkout is a clean copy of `origin/main`.

## 2. Gather the spec

Fetch, for spec issue `N`:

- **The spec**: `gh issue view N --json number,title,body,state,url`. The body is the spec. When the issue is closed, the spec has had its closure: fetch nothing more, and go to *A closed spec* below, which takes the place of the rest of this skill.
- **Its sub-issues**: `gh api --paginate repos/{owner}/{repo}/issues/N/sub_issues --jq '.[] | {number, title, state, state_reason}'`.
- **Each sub-issue's PRs**: for each sub-issue `S`,

  ```bash
  gh api graphql -F owner='{owner}' -F repo='{repo}' -F n=S -f query='query($owner:String!,$repo:String!,$n:Int!){repository(owner:$owner,name:$repo){issue(number:$n){closedByPullRequestsReferences(first:20,includeClosedPrs:true){nodes{number title state}}}}}' --jq '.data.repository.issue.closedByPullRequestsReferences.nodes[] | select(.state == "MERGED")'
  ```

- **Its slug**: the spec's title in kebab-case: lowercase it, turn each run of characters other than `a`–`z` and `0`–`9` into one hyphen, and trim hyphens from both ends. The landed spec will be `docs/specs/<slug>.md`, and its story ledger is `docs/specs/<slug>.ledger.json`.
- **Its ledger**: `docs/specs/<slug>.ledger.json` on `main`, if there is one. With none, the coverage reviewer writes the ledger's first version.
- **Its baseline**: `npm run evals -- stale`, run on the commit from step 1. Each entry in the `stale` array it prints, a `case` with its current `hash`, is a baseline finding, whichever spec made the case stale, and a case with no result yet is one too. So a spec can't close while any eval case is stale. When it exits 2, tell the operator why, from what it printed, and stop: never take that as no stale cases.

Sort the sub-issues into three sets:

- **Waived**: closed with `state_reason` `not_planned`. Read each one's body and comments (`gh issue view S --comments`): the operator's reason is there.
- **Open**: still open. Note what each asks for.
- **Done**: closed as `completed`, with their merged PRs. These are the reviewers' pointers.

A sub-issue may carry several findings, listed in its body. Tell the operator the spec's title, the commit, whether it has a ledger on `main`, how many sub-issues are done, open and waived, and how many eval cases are stale.

Then count the spec's **findings runs**, before any reviewer starts: the distinct commits named in the "Found by spec review (…) at <commit>" line of its sub-issues, waived ones included:

```bash
gh api --paginate repos/{owner}/{repo}/issues/N/sub_issues --jq '.[].body // "" | capture("(?m)^Found by spec review \\([^)]*\\) at (?<commit>[0-9a-f]+)"; "g") | .commit' | sort -u | wc -l
```

This is the **run budget**. At three or more, the spec isn't converging: list its open sub-issues, each as `#S title`, and ask the operator whether to review again or stop to fix or waive them. Start no reviewer until they answer. On stop, end the run there: no review, no ledger, and nothing opened or closed. On yes, go on to step 3, and the run ends in findings or clean like any other. Under three, go on without asking.

Done when every sub-issue is in exactly one set, and the run budget lets the review go on.

### A closed spec

A closed spec is landed as `docs/specs/<slug>.md`, with its ledger beside it. Take as the base the last commit that changed the ledger: `git log -1 --format=%H -- docs/specs/<slug>.ledger.json`. Call the `review-ledger` skill with the Skill tool, giving it the landed spec's path and that base, and follow it to its end.

Then give the operator what it handed back, and stop: the ledger it leaves uncommitted is theirs to take to a branch.

## 3. Review

Spawn both reviewers in one message, as two `general-purpose` subagents, so they run in parallel with fresh context. Each prompt includes:

- the spec issue's number, title, URL and full body, verbatim;
- the commit from step 1, and that the working tree at the repo root is that commit;
- the **done** sub-issues, each as `#S title` with its merged PRs as `PR #P title`, as pointers to where to look;
- for the coverage reviewer only, the ledger's path, `docs/specs/<slug>.ledger.json`, and the ledger on `main` from step 2, verbatim, or that there is none;
- for the coverage reviewer only, [the ledger's rules](../review-ledger/references/ledger.md) from the `review-ledger` skill, verbatim;
- for the conformance reviewer only, that the spec's ledger, `docs/specs/<slug>.ledger.json`, may appear or change in the working tree while it reads, and is not its concern;
- that a survivor `npm run mutate` lists is never a finding, on either axis: it is a question about the tests, answered while its ticket is built, and each review could raise new ones without end;
- its brief, below, pasted in full;
- the high-signal bar: "Flag only findings you are certain of, each one worth an issue an agent will act on. If you are not certain a finding is real, leave it out. A short report, or `No findings.`, is a good result."

Keep the waived and open sub-issues out of both prompts: each reviewer judges the code alone, and step 5 sets its findings against the tracker.

**Conformance brief**: "Judge the whole tree at this commit, not a diff, against the spec. The sub-issues and PRs point to where to look; the spec alone is the scope, and it is a slice of the requirements, so judge against the spec, not `docs/requirements/`. Landing the spec, accepting its ADRs and marking the stories it supersedes with their successor are closure's work, after this review, so leave them out. A change made by a PR outside the pointers, such as a later spec's, answers to that spec; leave it out too. Report: (a) stories or decisions the spec asked for that are missing or partial; (b) behaviour traceable to this spec's sub-issues or PRs that the spec didn't ask for (scope creep); (c) stories or decisions that look implemented but where the implementation looks wrong. Quote the spec line for each finding, with `path:line` evidence. Change nothing. Under 400 words."

**Coverage brief**: "Call the `classify-stories` skill with the Skill tool, by that bare name, giving it the spec's body above and the working tree as what holds the stories now, and build a row from each entry it hands back, with its story, part, class and clause: one row per story, or per part of a split story. For each `test` or `enforcer` story or part, find the deterministic tests that would fail if its behaviour were removed: tests `npm test` runs. You own the spec's ledger, its proof included. Write the ledger to its path, in the shape of `schemas/ledger.schema.json`, ordered by story, then part, each row holding what *A row* in the ledger's rules says, its fair mutations included. With no ledger given, write a row for every story and part, with `issue` set to the spec issue's URL. With a ledger given, it is the one on `main`: apply to it, and return, only the rows to add, change or remove, each with its reason, and for a class flip say why the class changed. Keep every other row, and the order, as they are, and with no row to change write nothing. Never write or change a waiver, only drop one as the ledger's rules say. The ledger is the only file you change: leave it in place, uncommitted. Make no clone or copy of the repo: `specs pinned` works in a throwaway clone of its own, which holds the checkout's uncommitted files. Read each new or changed mutation against its row, and correct one that isn't fair by the ledger's rules, whether or not the tests catch it. Also check yourself that every story in the spec has a row, or a row per part, and that no row names a story the spec lacks: `specs check` can't see the stories of a spec that hasn't landed. Then run `npm run specs -- check` and `npm run specs -- pinned <the ledger's path>`, even when you changed no row, and settle what they report by *Settling the check and the proof* in the ledger's rules. When `specs pinned` exits 2, it proved nothing: stop, and report that and what it printed. Then report: (a) `test` or `enforcer` rows with no tests, even when the code works, quoting the story, with where its behaviour lives and the test that would pin it: these are the findings; (b) the `eval-only` rows, listed by story with their eval cases and waivers: one with neither a case nor a waiver is a finding, whatever its spec, quoting the story, with what an eval case would have to show, and any other is listed, not raised. A `done` row is never a finding. List the `done` rows here too, by story. A row of an earlier spec's ledger that this spec supersedes, and that doesn't name its successor yet, is never a finding: closure marks it. Report too (c) each fair mutation that no named test catches, quoting the story, with the mutation and the test to fix: these are findings as well, and the mutation stays in its row. End with the JSON your last `specs pinned` run printed, whole, in a fenced block. Under 400 words, the rows and that JSON aside."

Done when both reports are back.

## 4. Ledger

Take both reports as they stand. Check no finding against the code, the docs or a PR, and judge no row: the reviewers' high-signal bar and the operator's waiver are the protection against a wrong finding.

To **restore the ledger** means `git checkout -- docs/specs/<slug>.ledger.json` when the ledger is on `main`, otherwise `rm -f docs/specs/<slug>.ledger.json`.

When the coverage reviewer reports that `specs pinned` exited 2, nothing was proven: restore the ledger, tell the operator what it printed, and stop, without sending the report back.

Run `npm run specs -- check`. It must report no finding for `docs/specs/<slug>.ledger.json`. Never hand on a ledger the check rejects.

Then read the `specs pinned` JSON in the coverage report. Each finding in it must be among the coverage findings; one that a named test catches nothing counts as among them when that is the test to fix in a coverage finding. Don't run `specs pinned` yourself: the reviewer's run is the proof, until a waiver drops a mutation in step 5.

The coverage report **can't be used** when any of these holds:

- the check rejects the ledger, or there is none at its path;
- the report holds no `specs pinned` JSON;
- a finding in that JSON isn't among the coverage findings.

Send it back to the same reviewer, with the SendMessage tool, saying what is wrong, and take its second report through this step again. Send it back only once: when the second report can't be used either, restore the ledger, tell the operator why, and stop. Never repair the ledger yourself.

Leave the file in place: step 7 commits it or hands it on. Whenever this run stops before then, or stops in step 7 without committing it or handing it on, restore the ledger first, so the next run starts from a clean `main`. When `git status --porcelain` shows no change to it, the ledger on `main` is current and this run has no ledger to hand on.

Done when the specs check reports no finding for the ledger, and every finding in the reviewer's `specs pinned` JSON is among the coverage findings.

## 5. Sift

Check each `waiver` in the ledger first. It holds only when its `issue` links a sub-issue in the waived set that raised that row's gap. One that doesn't hold is a coverage finding: quote the story, and give the link and why it doesn't hold. Remove it from its row, whatever the finding matches below, so that no closure lands a gap the operator no longer accepts, and give why it doesn't hold as the changed row's reason.

Set each finding, from both reports, and from the baseline, against the tracker:

- **Waived**: a waived sub-issue already raised the same gap (same story or decision, same missing behaviour or test). Skip it, and note the sub-issue it matches.
- **Open**: an open sub-issue already carries the same work. Skip it, and note the sub-issue.
- **New**: anything else.

Match on substance, not wording, and finding by finding: a sub-issue may list several findings, so set each new finding against each finding it lists, never against the sub-issue as a whole. When a finding only partly overlaps a waived or open finding, the part it doesn't cover is new.

Baseline findings match by case. A waived baseline finding is skipped only while its case still has the hash the finding names: once the case changes again, it is a new finding. An open one is matched by its case alone, whatever its hash, since the recording run it asks for covers the change too.

Only a waiver drops a fair mutation from its row. When a waived finding is a fair mutation the named tests miss, drop that mutation from its row, and each test that then catches nothing. A row left with no tests has `mutation` null, and the waiver covers that gap too, so it isn't a new finding. Give the waived sub-issue as the changed row's reason, then prove the ledger again, since the row changed after the reviewer's proof: run `npm run specs -- check`, which must report no finding for it, and `npm run specs -- pinned docs/specs/<slug>.ledger.json`, which must report only open and new findings, counted as in step 4. When your edit can't be corrected to get there, or `specs pinned` exits 2, restore the ledger, tell the operator what was reported, and stop.

Only a waived sub-issue gives an `eval-only` row a waiver. When a waived finding is such a row with no case, set the row's `waiver`: its `reason` is the operator's, from the sub-issue, and its `issue` is the sub-issue's URL. When the sub-issue gives no reason, ask the operator for it, and never supply one yourself. Give the waived sub-issue as the changed row's reason.

When you set or remove a `waiver`, run `npm run specs -- check`, which must report no finding for the ledger. The row names no tests, so there is nothing to prove again. When your edit can't be corrected to get there, restore the ledger, tell the operator what was reported, and stop.

When this step changes the ledger, there is a ledger to hand on, even if step 4 left none.

Done when every finding is waived, open or new, the ledger holds no waived mutation, and each waived `eval-only` row with no case has its waiver.

## 6. Aggregate

Present the two reports under `## Conformance` and `## Coverage` headings, verbatim or lightly cleaned, the coverage report's eval-only rows listed, and counted as findings only where the brief raised them. List its `done` rows there too, by story, never as findings. Add each waiver step 5 found not to hold to the coverage findings. Leave out the raw rows; under `## Coverage`, say instead whether this is the ledger's first version or which rows changed, each with its reason. Mark each finding step 5 skipped with the sub-issue it matches, e.g. `(waived in #41)` or `(open in #44)`.

Each axis stands alone, in its reviewer's order, so one can't mask the other: a change can pass one and fail the other.

Under a `## Baseline` heading, list each stale eval case with its current hash. Mark each one step 5 skipped the same way.

End with a one-line summary: the new findings per axis and in the baseline, how many step 5 skipped, and the worst new finding within each axis, if any. Never name one worst finding across the axes.

## 7. Outcome

Take exactly one. In the commands below, `N` is the spec issue's number, `<url>` its URL from step 2, and `close-spec-N` the closure branch, one per spec.

### Findings

When step 5 left any new finding, group the new findings into sub-issues: one sub-issue per spec subsection and axis.

- A finding's subsection is the `###` heading its spec line sits under, or its `##` heading when there is none, such as Implementation Decisions.
- Conformance and coverage findings never share a sub-issue, even within one subsection, so one axis can't mask the other.
- When a group is too big for one agent session to finish, split it into sub-issues that each fit one, such as by story range.
- Baseline findings go in one sub-issue of their own, labelled `ready-for-human` in place of `ready-for-agent`, since recording them is the operator's run to start. Title it as recording those stale eval cases, and write its body in the shape below with `baseline` as its axis, the eval ledger in place of the spec subsection, and no `Spec:` line. List each case as a finding that names the case and its current hash, in full since later reviews compare it, and give the sub-issue one criterion: `npm run evals -- stale` lists none of those cases on `main`, after a recording run the operator starts with `npm run evals -- run --stale`.
- The ledger goes in the first `ready-for-agent` sub-issue, never the baseline one, which has no PR to commit it. When only baseline findings are new and step 4 left a ledger to hand on, open one more sub-issue, labelled `ready-for-agent`, only to commit the ledger. Title it as committing the spec's story ledger, and write its body in the shape below. It lists no findings: under `## What to build` it says only that it commits the ledger spec review wrote at <commit>, and its criteria are only the ones the ledger adds, below. With no ledger to hand on, open no such sub-issue.

Open each sub-issue as its own issue, then link it as a sub-issue of the spec:

```bash
gh issue create --label ready-for-agent --title "<the subsection and axis, as the work to do>" --body "$(cat <<'EOF'
<body>
EOF
)"
gh api --method POST repos/{owner}/{repo}/issues/N/sub_issues -F sub_issue_id=<id>
```

where `<id>` is the new issue's database id, from `gh api repos/{owner}/{repo}/issues/<new number> --jq .id`, not its number. Write the body in this shape, listing its findings, each with its axis and the spec line it traces to:

````markdown
## Parent

#N

## What to build

Found by spec review (<conformance | coverage>) at <commit>, in <the spec subsection>.

- **<conformance | coverage>**: <what is missing, partial, unasked for or wrong, which story no test pins or no eval case covers, which waiver doesn't hold, or which fair mutation the named tests miss>. Spec: "<the spec line it traces to>". <The code or tests involved, as paths.>
- <one bullet per finding>

## Acceptance criteria

- [ ] <one checkable result per finding; for coverage, a deterministic test in `tests/` that fails when the behaviour is removed, named in that story's ledger row with the mutations it catches, so that `npm run specs -- pinned docs/specs/<slug>.ledger.json` reports nothing for that row, or, for an `eval-only` row, an eval case in `evals/cases/` that covers it, named in that row's `evalCase`>

## Blocked by

<None (can start immediately), or, when the first `ready-for-agent` sub-issue carries a new ledger and this sub-issue's criteria name ledger rows, that first one's number>
````

When step 4 left a ledger to hand on, the first `ready-for-agent` sub-issue's body carries the full ledger, as a fenced JSON block, so that sub-issue's PR commits it and the ledger reaches `main` with the next PR. Add it to that body, before `## Blocked by`:

````markdown
## Story ledger

<"First version of the ledger." or each changed row, with its reason>

```json
<the full ledger from step 4>
```
````

and add this line to its acceptance criteria:

```markdown
- [ ] `docs/specs/<slug>.ledger.json` is committed, holding the ledger above, and `npm run specs -- check` passes
```

When the ledger's `eval-only` rows name cases, add this line too. Closure can't change a case, so its tags land with the ledger:

```markdown
- [ ] Each eval case the ledger names carries `spec:<slug>` and the `story:<n><part>` tag of each row naming it, beside any other spec's tags, and `npm test` passes
```

GitHub refuses an issue body or comment over 65,536 characters, and a ledger with its mutations can be longer. When that body would pass 60,000, put the ledger in comments on that sub-issue instead: cut the file between lines into parts of at most 60,000 characters, and post each in order with `gh issue comment <number> --body-file <file>`, as a fenced JSON block headed `Story ledger, part <i> of <n>`. In the body, replace the JSON block with "The full ledger is in this issue's comments, in <n> parts: join their blocks in order.", and in the criterion replace "the ledger above" with "the ledger in the comments". Check that the posted parts, joined, equal the file before you restore it.

Then restore the ledger, as in step 4, so the checkout is `main` again.

A closure PR from an earlier clean run is now stale: the spec isn't clean at this commit, so merging it would close the spec early. When `gh pr list --head close-spec-N --state open --json number --jq '.[].number'` prints a PR, close it with a comment that names the issues you opened: `gh pr close <P> --comment "<comment>"`. Its review comments stay on it, and the next clean run reads them.

List the issues you opened, each with its number, title and how many findings it lists, which one carries the ledger, and any closure PR you closed, and stop. One opened only to commit the ledger lists none. The operator runs the review again once they are fixed or waived. From the spec's third findings run, the run budget in step 2 asks them first.

### Clean

When step 5 left no new finding, open the closure PR: the single change that ends the spec. It lands the spec, commits its ledger, marks each story its spec supersedes, accepts its ADRs and closes the issue, and touches nothing else: no landed spec, no requirement, nothing in the research wiki, and in another spec's ledger only the rows its `Supersedes` section names, each by gaining `supersededBy` and dropping its tests, `mutation`, `evalCase` and `waiver`. CI enforces this on a `close-spec-` branch with `npm run specs -- closure --base origin/main`. Never merge it and never turn on auto-merge: the operator's merge is the acceptance.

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

The file name is the spec's slug from step 2. When `docs/specs/<slug>.md` already exists, stop and tell the operator: a landed spec never changes, so two specs can't share a title.

Start the closure branch from the pinned commit, replacing any local one: `git switch -C close-spec-N`. The ledger comes with it, uncommitted.

Write the front matter and title, in the shape of [the spec template](../../../docs/templates/docs/spec.md):

```markdown
---
type: spec
status: built
date: <today, from `date +%F`>
issue: "<url>"
requirements:
  - ../requirements/<NNNN-slug>.md
tags: [spec, <one to three lowercase kebab-case tags naming the spec's subject>]
---

# <the issue's title>

```

`requirements:` lists each requirement the issue names, one line each, as a path from `docs/specs/`. When the issue names none, list the requirements in `docs/requirements/` the spec delivers all or part of, and name them in the closure PR's description for the operator to check.

Then append the issue's body exactly as it stands, with Windows line endings made plain: `gh issue view N --json body --jq .body | tr -d '\r' >> docs/specs/<slug>.md`. Never retype, reword or trim it: the landed spec is the issue's final text.

Done when the spec file holds the front matter, the title and the body, and the ledger sits beside it.

#### Accept the ADRs

In each ADR to accept, change exactly two front-matter lines, in the same edit:

- `status: proposed` becomes `status: accepted`;
- the `spec` line, quoted or not, becomes `spec: ../../specs/<slug>.md`.

Change nothing else in the file.

Done when every ADR to accept reads `accepted` and points at the landed spec.

#### Mark the superseded stories

When the landed spec has a `## Supersedes` section, take each of its lines, `- [<spec title>](<issue URL>) story 10[, part a]: by story 3[, part b]`. Find the landed spec in `docs/specs/` whose `issue` front matter is that URL, and the ledger beside it. In that ledger's row for story 10, and for a split story part a, make exactly these changes:

- add `supersededBy`, holding `issue` as `<url>`, this spec's issue URL, not the one the line links, `story` as the "by" story, 3, and `part` as the "by" part only when the line names one;
- set `tests` to `[]`, and `mutation` and `evalCase` to `null`, and remove any `waiver`. Leave the tags on the eval cases it named: a superseded row still accounts for them.

Change nothing else in that ledger. With no `Supersedes` section, skip this.

Done when each row the section names has its `supersededBy`.

#### Check

Stage the spec file, the spec's ledger, the accepted ADRs and each ledger whose rows you marked superseded with `git add`: the docs check reads only files git tracks. Run `npm run docs -- check` and `npm run specs -- check`; both must pass. The docs check holds the landed spec and the ADRs to their front-matter schemas, and the specs check now holds the spec's file name to its title and the ledger to the landed spec, so a story with no row fails it. Then `git status --porcelain` must list only the new spec file, the spec's ledger, the accepted ADRs and the ledgers whose rows you marked superseded. When any of these checks fails, fix the closure's own edits. Never change another file to make a check pass. When you can't fix them, discard the closure with `git switch --discard-changes main`, `rm -f docs/specs/<slug>.md`, `rm -f docs/specs/<slug>.ledger.json` when the ledger isn't on `main`, and `git branch -D close-spec-N`, so `main` is left clean, tell the operator what failed, and stop.

Done when both checks pass and only the closure's files changed.

#### Push

Commit the spec file, the spec's ledger and the accepted ADRs, with each ledger whose rows you marked superseded, as `Close spec #N: <title>`.

When an earlier run's branch is on `origin`, check `git log --oneline origin/main..origin/close-spec-N` shows only a `Close spec #N` commit. When it shows anything else, someone else pushed to it: stop, tell the operator, and leave the branch as it is. Otherwise replace it: `git push --force-with-lease -u origin close-spec-N`.

Done when `origin/close-spec-N` holds the one closure commit.

#### Open the PR

Write the PR body in this shape:

```markdown
Closes #N

Closure of spec #N, <title>. Spec review was clean at <commit>.

- **Lands the spec** as `docs/specs/<slug>.md`.
- **Commits the ledger** as `docs/specs/<slug>.ledger.json`: <"its first version", each changed row with its reason, or "unchanged">.
- **Marks superseded** <each row as `<ledger>` story <n>[<part>] by story <m>[<part>], or "nothing">.
- **Accepts** <each ADR as a link to its file, or "no ADRs">.
- **Leaves out** <each ADR left out, with its reason and a link to the rejecting comment, or "nothing">.

Merging this PR accepts the spec and the ADRs above. To reject an ADR, leave a review comment saying so, then run spec review again.
```

With no open closure PR, open one: `gh pr create --base main --head close-spec-N --title "Close spec #N: <title>" --body "<body>"`. With one open, update it in place: `gh pr edit <P> --title "Close spec #N: <title>" --body "<body>"`.

Switch back with `git switch main`, give the operator the PR's URL with the ADRs accepted and left out, and stop.
