---
type: requirement
id: REQ-0014
level: solution
category: non-functional
quality: reliability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Red work cannot move on

## Need

The operator needs work that fails the repo's checks unable to move on: an agent can't end its turn, a push can't leave and a PR can't merge while the checks are red.

## Rationale

A failure found later costs more, and a red main branch blocks everyone. Binding the checks wherever work moves on keeps every step green.

## Acceptance criteria

- [ ] An agent's turn ending with the checks red is blocked, with the failures shown.
- [ ] A push with the checks red is refused.
- [ ] A PR with the checks red can't merge.
- [ ] An agent can't skip the push check.

## Sources

- [Slice 1: what npm run check runs, and where it binds before required checks exist](https://github.com/rehbeinjarrod/scorpion/issues/76)
- [The Stop hook stops an agent ending its turn red](https://github.com/rehbeinjarrod/scorpion/issues/142)
- [pre-push aborts a red push, installed by prepare](https://github.com/rehbeinjarrod/scorpion/issues/143)
- [Refuse an agent's push that skips pre-push](https://github.com/rehbeinjarrod/scorpion/issues/200)
- A Claude Code hook receives JSON on stdin and answers with its exit code and output, and exit 2 blocks the action ([Claude Code hooks](https://code.claude.com/docs/en/hooks)).
