---
type: requirement
id: REQ-0037
level: solution
category: constraint
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md
tags: [requirement]
---

# Code runs directly on supported Node

## Need

The operator needs the product's code to run directly on a supported Node release, with no compile step or loader in development and nothing beyond Node for users.

## Rationale

A build step in the loop slows every change and can drift from the source; a second runtime is one more thing users must install.

## Acceptance criteria

- [ ] Every script runs from its source with Node alone.
- [ ] Syntax Node can't run directly fails the checks.
- [ ] The minimum Node version is declared, and is a supported release.

## Sources

- [ADR 0004](../architecture/decisions/0004-run-typescript-directly-on-node-by-type-stripping.md)
- [Toolchain and first lint check: front matter against generated schemas](https://github.com/rehbeinjarrod/scorpion/issues/2)
- Node runs TypeScript directly by stripping erasable types, with no type check, and refuses syntax that needs transforming ([Node TypeScript](https://nodejs.org/api/typescript.html)).
- Node 22, 24 and 26 are LTS lines, each supported for a fixed period ([Node releases](https://nodejs.org/en/about/previous-releases)).
