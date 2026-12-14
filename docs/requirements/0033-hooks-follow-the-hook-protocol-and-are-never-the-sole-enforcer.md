---
type: requirement
id: REQ-0033
level: solution
category: interface
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Hooks follow the hook protocol, and are never the sole enforcer

## Need

The operator needs every hook to follow Claude Code's hook protocol, and every rule a hook holds to be held by a check too.

## Rationale

A hook that misreads its input or answers wrongly blocks or lets through the wrong thing. Hooks run only in agent sessions, so a rule held only by a hook isn't held for anyone else.

## Acceptance criteria

- [ ] Each hook reads its input and answers as the protocol defines.
- [ ] Each rule a hook holds also fails a check that runs outside agent sessions.

## Sources

- [What npm run check runs, and where it binds before required checks exist](https://github.com/rehbeinjarrod/scorpion/issues/76)
- [Repo hooks: source guard, page lint, session-start summary](https://github.com/rehbeinjarrod/scorpion/issues/8)
- [The Stop hook stops an agent ending its turn red](https://github.com/rehbeinjarrod/scorpion/issues/142)
- [Pin that the Stop hook ignores stop_hook_active (Bind: The agent's turn, coverage)](https://github.com/rehbeinjarrod/scorpion/issues/155)
- A Claude Code hook receives JSON on stdin and answers with its exit code and output, and exit 2 blocks the action ([Claude Code hooks](https://code.claude.com/docs/en/hooks)).
