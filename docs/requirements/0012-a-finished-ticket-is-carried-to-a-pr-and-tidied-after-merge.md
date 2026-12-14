---
type: requirement
id: REQ-0012
level: solution
category: functional
priority: should
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# A finished ticket is carried to a PR and tidied after merge

## Need

The operator needs a finished ticket carried to a pull request that closes it, and the work tidied away once the PR merges.

## Rationale

Raising PRs and cleaning up branches and worktrees by hand is repetitive, and a missed step leaves stale branches or open issues.

## Acceptance criteria

- [ ] A finished ticket gets a PR that names and closes it.
- [ ] After merge, the ticket's branch and working copy are gone and its issue is closed.

## Sources

- [`pr` raises a ticket's PR with Auto-fix on](https://github.com/rehbeinjarrod/scorpion/issues/178)
- [`clean-up` closes out a merged ticket](https://github.com/rehbeinjarrod/scorpion/issues/179)
- A pull request that names its issue with a closing keyword closes it on merge ([Linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)).
