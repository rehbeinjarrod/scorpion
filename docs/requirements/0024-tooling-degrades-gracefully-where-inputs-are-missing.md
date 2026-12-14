---
type: requirement
id: REQ-0024
level: solution
category: non-functional
quality: flexibility
priority: should
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0002-local-only-research-wiki.md
tags: [requirement]
---

# Tooling degrades gracefully where inputs are missing

## Need

The operator needs the tooling to keep working where an optional input is missing, such as local research in a fresh clone, saying what it skipped.

## Rationale

Clones, worktrees and cloud sessions start without the local research. Tooling that fails there blocks all the work that doesn't need it.

## Acceptance criteria

- [ ] A command whose optional input is missing says so and does the rest of its job.
- [ ] The checks pass in a clone with no local research.

## Sources

- [Eval case wiki-capture/stops-with-no-wiki scores 0.83 in the baseline](https://github.com/rehbeinjarrod/scorpion/issues/397)
- [Pin `docs check` leaving out links in tracked research-wiki content](https://github.com/rehbeinjarrod/scorpion/issues/187)
- [ADR 0002](../architecture/decisions/0002-local-only-research-wiki.md): research is absent from other clones, worktrees and cloud sessions.
