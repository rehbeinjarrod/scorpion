---
type: requirement
id: REQ-0020
level: solution
category: non-functional
quality: performance-efficiency
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Checks are fast enough for where they bind

## Need

The operator needs each check fast enough for the point where it binds, so that binding it doesn't stall work.

## Rationale

A check run at every agent turn or push that takes too long gets skipped or bypassed. Costly checks belong where their cost is paid rarely.

## Acceptance criteria

- [ ] The checks run at every turn and push finish within the time their hook allows.
- [ ] Checks too costly for every turn run on a schedule or on request instead.
- [ ] A slow check can be named by its reported time.

## Sources

- [Slice 1: what npm run check runs, and where it binds before required checks exist](https://github.com/rehbeinjarrod/scorpion/issues/76)
- [What does StrykerJS cost over src/ with the command runner?](https://github.com/rehbeinjarrod/scorpion/issues/193)
- A Claude Code hook receives JSON on stdin and answers with its exit code and output, and exit 2 blocks the action ([Claude Code hooks](https://code.claude.com/docs/en/hooks)).
