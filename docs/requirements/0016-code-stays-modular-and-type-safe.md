---
type: requirement
id: REQ-0016
level: solution
category: non-functional
quality: maintainability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Code stays modular and type-safe

## Need

The operator needs the code to stay split into modules with fixed boundaries, and its types to hold without escape hatches.

## Rationale

Agents change code they haven't read in full. Fixed boundaries and sound types let a change be judged locally, and let the compiler catch what review misses.

## Acceptance criteria

- [ ] An import across a forbidden module boundary fails the checks.
- [ ] An unsafe type cast in product code fails the checks.
- [ ] The type check runs in strict mode and passes.

## Sources

- [Hold the code conventions and module boundaries in lint](https://github.com/rehbeinjarrod/scorpion/issues/197)
- [Remove the unsafe casts and ban new ones](https://github.com/rehbeinjarrod/scorpion/issues/198)
- [Slice 3: which conventions become lint rules](https://github.com/rehbeinjarrod/scorpion/issues/162)
