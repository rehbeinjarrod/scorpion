---
type: requirement
id: REQ-0009
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# A whole spec is reviewed against the code before it can close

## Need

The operator needs a whole spec reviewed against the code before it can close, with each gap raised as new work.

## Rationale

Tickets are checked one at a time, so a story can fall between them. A review of the whole spec catches what no single ticket covered.

## Acceptance criteria

- [ ] A review ends in exactly one outcome: new work for each gap found, or closure.
- [ ] Each gap names the story it fails and where.
- [ ] A spec with an open gap does not close.

## Sources

- [Spec review: two reviewers and the findings outcome](https://github.com/rehbeinjarrod/scorpion/issues/36)
- [Spec review: the closure outcome](https://github.com/rehbeinjarrod/scorpion/issues/37)
- [Pin the spec-review skill's reviewers, sift and outcomes with tests](https://github.com/rehbeinjarrod/scorpion/issues/116)
