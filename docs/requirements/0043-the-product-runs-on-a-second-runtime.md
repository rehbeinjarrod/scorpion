---
type: requirement
id: REQ-0043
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

# The product runs on a second runtime

## Need

The product runs on a JavaScript runtime other than Node, or ships as a native binary per platform.

## Rationale

Another runtime or a native binary could start faster, but users would need to install it, or get one build per system. ADR 0004 keeps Node, which Claude Code plugins already assume, so this end state is ruled out.

## Acceptance criteria

- [ ] The plugin runs with Node alone.

## Sources

- [ADR 0004](../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md)
- Node runs TypeScript directly by stripping erasable types, with no type check, and refuses syntax that needs transforming ([Node TypeScript](https://nodejs.org/api/typescript.html)).
