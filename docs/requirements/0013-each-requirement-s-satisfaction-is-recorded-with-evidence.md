---
type: requirement
id: REQ-0013
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
rules:
  - business-rules/0003-requirements-describe-end-states-independent-of-delivery.md
tags: [requirement]
---

# Each requirement's satisfaction is recorded with evidence

## Need

The operator needs a record of whether each requirement is satisfied, with the evidence for the verdict.

## Rationale

Specs name the requirements they slice, but slices add up only if someone judges the whole. Without a recorded verdict and evidence, no one can tell which requirements are met.

## Acceptance criteria

- [ ] Each requirement has a recorded verdict on its satisfaction.
- [ ] Each verdict cites the evidence behind it.
- [ ] A requirement with no verdict is listed.

## Sources

- [Backfill requirements that the landed specs slice](https://github.com/rehbeinjarrod/scorpion/issues/344): requirements sit under every slice, and their satisfaction is judged apart from any one slice.
