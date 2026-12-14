---
type: requirement
id: REQ-0044
level: solution
category: constraint
priority: wont
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md
tags: [requirement]
---

# The product ships as a native binary per platform

## Need

The product ships as a single native executable for each operating system and architecture.

## Rationale

A native binary would need no runtime at all, but means one build per system and architecture, on tooling still in active development. ADR 0004 ships Node code instead, so this end state is ruled out.

## Acceptance criteria

- [ ] The plugin ships one set of files for every platform.

## Sources

- [ADR 0004](../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md)
- Node's single executable applications build one binary per platform, and are still in active development ([Node SEA](https://nodejs.org/api/single-executable-applications.html)).
