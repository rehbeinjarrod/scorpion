---
type: requirement
id: REQ-0042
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

# Code runs only after a compile step or loader

## Need

The product's TypeScript runs only after a compile step, or through a loader that transforms it.

## Rationale

A compile step or loader would allow all of TypeScript's syntax, at the cost of a step in every edit-and-run loop and a dependency. ADR 0004 runs the code directly instead, so this end state is ruled out.

## Acceptance criteria

- [ ] No script needs a compile step or loader to run in development.

## Sources

- [ADR 0004](../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md)
- Node runs TypeScript directly by stripping erasable types, with no type check, and refuses syntax that needs transforming ([Node TypeScript](https://nodejs.org/api/typescript.html)).
