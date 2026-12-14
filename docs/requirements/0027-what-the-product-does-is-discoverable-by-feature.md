---
type: requirement
id: REQ-0027
level: solution
category: non-functional
quality: interaction-capability
priority: should
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# What the product does is discoverable by feature

## Need

The operator and agents need to find what the product does by feature: each feature's entry points, its docs and the tests that pin it.

## Rationale

Commands, hooks and skills are spread across the repo. Without a map by feature, a reader can't tell what exists or where to start.

## Acceptance criteria

- [ ] Every entry point is listed under exactly one feature.
- [ ] Each feature names the tests that pin it.
- [ ] Every command prints its usage when asked, and does nothing else.

## Sources

- [Map every command, hook and skill to a feature](https://github.com/rehbeinjarrod/scorpion/issues/221)
- [Print a command's usage with --help](https://github.com/rehbeinjarrod/scorpion/issues/289)
- Docs split into tutorials, how-to guides, reference and explanation, each serving one need ([Diátaxis](https://diataxis.fr/)).
