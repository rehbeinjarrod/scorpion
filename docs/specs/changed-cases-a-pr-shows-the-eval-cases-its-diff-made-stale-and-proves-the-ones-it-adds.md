---
type: spec
status: built
date: 2026-12-29
issue: "https://github.com/rehbeinjarrod/scorpion/issues/761"
requirements:
  - ../requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
tags: [spec, evals, staleness]
---

# Changed cases: a PR shows the eval cases its diff made stale, and proves the ones it adds

Slices this requirement:

- [REQ-0023: Agent judgement is evaluated, and a case reruns only when its inputs change](https://github.com/rehbeinjarrod/scorpion/blob/main/docs/requirements/0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md), its criteria that a story pinned by judgement has an eval case that scores it, and that a case whose inputs changed is listed as stale.

It follows [Case environment](https://github.com/rehbeinjarrod/scorpion/issues/730), which left reporting what a branch made stale until the eval budget was settled in [Decide when evals run, and what makes a case stale](https://github.com/rehbeinjarrod/scorpion/issues/728). It adds one exception to that budget: a PR that adds or edits an eval case runs it.

## Problem Statement

A PR can't show which eval cases it affects, and an eval case can merge without ever having run.

- **Stale cases have no owner.** `evals stale` lists every stale case on the branch, those already stale on `main` included. At least eight PRs from 23 to 26 December 2026 separated their own by hand, such as #709, which marked 24.
- **Nothing says why a case is stale.** The output is a case and a hash, so the reader has to work out which edit moved it.
- **New cases merge unrun.** Seven PRs from 19 to 26 December 2026 added 17 cases. #615, #620, #708 and #710 each say theirs hadn't run. #710's case later failed two runs and became #746.
- **Edited cases merge unrun too.** #755 changed `spec-review/raises-a-baseline-finding` along with its skill. The case then passed 3 of 5 in two runs, and became #758.
- **The PR section gives old advice.** The `pr` skill lists every stale case so that the operator runs them from the PR, but the operator now runs them from `main`, in batches.

## Solution

`evals stale --base <ref>` lists the stale cases this diff changed, each with its causes, and the other stale cases apart from them. `evals run --stale --base <ref>` runs only the first list. A PR's `## Stale evals` section shows that list.

When a ticket adds or edits an eval case, the agent building it runs that case on its branch as the last step of the build, before any PR, along with the cases of a new case's skill that the diff made stale. Every other run stays the operator's to start, and a stale case still never blocks a merge.

## User Stories

### What a diff made stale

1. As an agent building a ticket, I want `evals stale --base <ref>` to list the stale cases whose case environment differs from the one at the merge base with that ref, so that my ticket answers only for its own diff.
2. As the operator, I want each of those cases listed with every cause, so that I can see which edit moved it without comparing files.
3. As the operator, I want a cause given as the repo path of what moved (a skill's folder, a CLI's entry script, the case's own folder, a declared input, the settings file for hooks, or the file holding a pin), so that it names something I can open.
4. As the operator, I want a case with no counterpart at the merge base to give `new case` as its cause, so that an added case stands out from a changed one.
5. As an agent, I want a case to leave the list once the branch records a result for its current environment, so that the list is what is still to run.
6. As an agent, I want uncommitted and untracked files that git doesn't ignore to count, as they do for `evals stale` today, so that I can check before I commit.
7. As the operator, I want any ref accepted as the base, so that I can ask what has changed since an older commit, or on a spec's feature branch.
8. As the operator, I want a change only to coverage tags to give no cause, so that recording what a case covers still runs nothing.

### What the comparison can't see

9. As the operator, I want every other stale case listed apart, with no cause, so that none is hidden and none is blamed on this diff.
10. As the operator, I want the help to say that this second list holds cases already stale at the base, and cases moved by a package upgrade or by a change to how environments are built, so that I know what the comparison can't tell apart.
11. As an agent, I want `evals stale --base` to exit 2 and say why when the ref doesn't exist, there is no merge base, or the environments at the base can't be built, so that a failed comparison never reads as nothing stale.
12. As a user of `evals stale` with no `--base`, I want its output unchanged, so that spec review's baseline still works.
13. As the operator, I want the comparison to change nothing in the checkout and leave no temporary folder behind, so that it is safe to run at any point in a build.

### Running them

14. As an agent, I want `evals run --stale --base <ref>` to run only the stale cases this diff changed, so that I never pay for cases another change made stale.
15. As an agent, I want `--case` to narrow that run as it narrows `--stale` today, so that I can run one skill's cases.
16. As an agent, I want `--base` without `--stale` to print the usage and exit 2, so that a mistyped command starts no paid run.
17. As the operator, I want the canary case to run first, and nothing to run when the scope picks no case, as today, so that a branch run follows the same rules as any other.

### Proving a new or edited case

18. As the operator, I want the agent building a ticket that adds an eval case to run it on its branch without asking me, so that no case merges without showing that it works.
19. As the operator, I want that run to include every case of the new case's skill that the diff made stale, however many there are, so that a skill's change is checked against all of its cases as the skill grows.
20. As the operator, I want stale cases of any other skill left out of that run and listed in the PR, so that a ticket aimed at one skill doesn't pay for something shared that it also changed.
21. As the operator, I want a ticket that edits an existing case to run that case, and no others on its account, so that a changed prompt or grader is checked without rerunning the whole skill.
22. As the operator, I want these runs to come last, after `mutate` is answered and just before the PR, so that a later fix doesn't make a fresh result stale.
23. As the operator, I want `specs pinned --base` run again when a failing case led to a fix, so that the ledger proof still covers the code that merges.
24. As the operator, I want a new case to reach a pass verdict before the PR opens, so that what merges is a working case.
25. As the operator, I want an existing case that fails to be run once more, then fixed, or listed in the PR with both results, so that noise is told from a regression and I decide what is left.
26. As the operator, I want the results committed in the eval ledger on the ticket's branch, so that `main` has them once the PR merges.
27. As the operator, I want the PR to say that the cases haven't run, and why, when the machine can't run evals, so that a cloud session can still open its PR and I know what is left to me.
28. As the operator, I want a ticket that neither adds nor edits a case to run no evals, so that the budget settled in #728 holds everywhere else.

### Reporting and docs

29. As the operator, I want a PR's `## Stale evals` section to list only the stale cases its diff changed, each with its causes, so that I can see what the change puts at risk.
30. As the operator, I want that section to say the listed cases wait for my next batch from `main`, so that nobody runs them from the PR.
31. As the operator, I want `spec-review` to say that recording its baseline findings is my run to start, without saying that only I ever start a recording run, so that the skills agree with the exception.
32. As an agent, I want `evals --help` to describe `--base` on both commands, its two lists and its causes, so that I can use it without reading the source.
33. As a reader, I want the feature map to describe `--base` and name the tests that pin it, so that the docs match the tool.

## Supersedes

- [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346) story 41, part a: by story 29, part a
- [Eval layer](https://github.com/rehbeinjarrod/scorpion/issues/346) story 41, part b: by story 29, part b

## Implementation Decisions

- **Both sides are built by the checkout's own code.** The base is a throwaway checkout of the merge base with this checkout's installed packages linked in, as `specs pinned` links them. Its case environments are built by the same function as today's and compared file by file. That needs no second way to build an environment and no change to the eval ledger's schema.
- **"Changed by this diff" and "stale" are separate tests, and a case must meet both.** A case that changed but already has a result for its current environment isn't listed.
- **An environment remembers where each file came from**, so a cause can be a repo path and not a path in the workspace. The origin is left out of the hash, so this change makes no case stale.
- **A CLI is one cause.** It is named by its entry script, not by the source files its bundle holds.
- **The merge base is found as `specs pinned --base` finds it**, so the two commands mean the same diff.
- **Known blind spot.** A package or esbuild upgrade, or an edit to the environment code, looks the same on both sides, so those cases fall in the second list. They aren't guessed at.
- **Scope comes from the existing `--case` filter.** For a new case the agent passes its skill's glob, and for an edited case the case itself. The command holds no rule about which skill counts, and there is no limit on the number of cases.
- **An edited case is one with its own folder among its causes.** This follows from leaving coverage tags out of the environment.
- **A rerun names its case without `--stale`**, since a failed result is still a recorded one.
- **Where the rule lives.** In the `finish-build` skill, with the other build steps that follow the code review. It was built in the repo's `AGENTS.md`, and [#799](https://github.com/rehbeinjarrod/scorpion/issues/799) moves it. The `pr` skill isn't only used after a build and loads none of a build's concerns, so it never runs evals. It only reports, in its `## Stale evals` section, from the command and from what the build said.
- **No new check.** Nothing enforces the runs, so a stale or failing case blocks no merge.
- **No ADR.** All of this is cheap to reverse.
- **Order.** `evals stale --base` first, then its causes and `evals run --stale --base`, then the `pr` skill's section, then the build rule.

## Testing Decisions

- **One seam for the commands: the `evals` command's entry function**, run against a temporary git repo with a commit to act as the base. A good test changes a file in that repo and asserts on the output, the exit code and the files left, never on how environments are compared.
- **Causes, through `evals stale --base`:** one test for each kind of cause, one for a case with two causes, and one for a new case. Changing only coverage tags lists nothing.
- **The two lists:** a case already stale at the base and unchanged since is in the second list only. A case stale at the base and changed again is in the first.
- **Failures:** a missing ref, and a base whose cases can't be read, each exit 2 with the reason. After every run the checkout is unchanged and no temporary folder is left.
- **Runs, through `evals run --stale --base`:** the fake `claude` the tests already use shows which cases ran.
- **The rule and the skills' wording:** pinned by the existing tests that read the skills.
- **What only an agent's judgement satisfies, in the PR's section:** eval cases on the `pr` skill, on the existing fake `gh`, with a fake `evals` script in the workspace as `spec-review/raises-a-baseline-finding` has. By this spec's own rule, the ticket that adds them runs them.
- **An agent following the build rule:** scored by eval cases on `finish-build`, once [#799](https://github.com/rehbeinjarrod/scorpion/issues/799) has moved the rule there. Until then only the rule's text is pinned.
- **Prior art:** the tests of `evals stale`, of `evals run`, and of `specs pinned --base` with its causes.

## Out of Scope

- Running evals on any PR that neither adds nor edits a case, and running any case in `check`.
- Letting the Evals workflow run from a branch.
- Building each spec on its own feature branch. `--base` takes any ref, so it won't stand in the way.
- Recording which commit a result came from.
- Running cases side by side.
- Reordering the other steps after code review, which is [#742](https://github.com/rehbeinjarrod/scorpion/issues/742).
- Writing cases for the uncovered eval-only rows, which is [#729](https://github.com/rehbeinjarrod/scorpion/issues/729).

## Further Notes

- **The comparison is cheap.** Building all 105 case environments takes about half a second, measured on 27 December 2026.
- **Causes are few.** Replaying the 77 merges from 19 to 27 December 2026 with today's environment code, 32 made existing cases stale, a median of 12 and at most 79. Most of those cases had a single cause.
- **It matches what authors found by hand.** For #709 the replay gives 24 cases, the number its author marked.
- **What a run costs.** The last full run recorded $38.32 for 105 cases, about $0.37 a case, as a measure of subscription usage.
- **#729 waits for the build rule, not for this spec to close.** This spec's review in turn waits for [#799](https://github.com/rehbeinjarrod/scorpion/issues/799), one of #729's tickets, which moves the build rule into a skill that a case can score, since every eval-only row must name a case. #729 adds cases for 60 rows, each case covered by this rule. One of those rows is part b of the Eval layer story superseded above, so it leaves #729's list when this spec closes.
- **Two branches can record the same case.** Whichever ledger entry survives the merge, a result that doesn't match the merged environment shows as stale.

