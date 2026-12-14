---
type: requirement
id: REQ-0040
level: solution
category: data
priority: wont
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0002-local-only-research-wiki.md
tags: [requirement]
---

# Research is shared across every clone

## Need

The research wiki is shared through git, so every clone, worktree and cloud session has it.

## Rationale

Sharing research would let every session read it, but it is written as private notes, and committing it would keep it in git's history for good. ADR 0002 keeps it local, so this end state is ruled out.

## Acceptance criteria

- [ ] Git tracks no research content beyond the wiki's rules and dashboard.

## Sources

- [ADR 0002](../architecture/decisions/0002-local-only-research-wiki.md)
