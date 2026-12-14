---
type: requirement
id: REQ-0022
level: solution
category: non-functional
quality: safety
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Costly or destructive operations are safe by default

## Need

The operator needs a costly or destructive operation to do nothing harmful unless asked explicitly: a destructive one shows its plan first, and a costly one runs in full only when asked to.

## Rationale

An agent or a typo can start an operation by accident. Defaults that show rather than do mean a mistake costs a re-run, not lost work or spend.

## Acceptance criteria

- [ ] A destructive operation shows what it would change, and changes nothing without an explicit flag.
- [ ] A costly operation given no scope prints its usage and exits, rather than running in full.

## Sources

- [`wiki move`: link-safe PARA moves with a dry run](https://github.com/rehbeinjarrod/scorpion/issues/7)
- [Make full mutate and specs pinned runs need --all](https://github.com/rehbeinjarrod/scorpion/issues/290)
- [`wiki-review` skill: drafts, disputes and PARA moves](https://github.com/rehbeinjarrod/scorpion/issues/12)
