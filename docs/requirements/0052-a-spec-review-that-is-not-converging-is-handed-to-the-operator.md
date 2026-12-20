---
type: requirement
id: REQ-0052
level: solution
category: functional
priority: should
originator: Jarrod Rehbein
status: draft
date: 2026-12-20
derives-from:
  - 0009-a-whole-spec-is-reviewed-against-the-code-before-it-can-close.md
tags: [requirement]
---

# A spec review that isn't converging is handed to the operator

## Need

The operator needs a spec whose reviews keep finding gaps brought to them before it is reviewed again, so that they decide whether to review, fix or waive.

## Rationale

A spec is reviewed again until it is clean. When its findings keep coming back, each review costs time and usage without moving it closer to closure, and nobody is asked whether to keep going.

## Acceptance criteria

- [ ] After a set number of reviews that found gaps, a review lists the spec's open gaps and asks the operator before reviewing.
- [ ] Without the operator's yes, the review stops before reviewing, changing nothing.
- [ ] With the operator's yes, the review still ends in exactly one of its two outcomes.
- [ ] A spec with fewer reviews that found gaps is reviewed without asking.

## Sources

- [What spec-review convergence adds](https://github.com/rehbeinjarrod/scorpion/issues/347)
- [Write the spec-review convergence spec issue](https://github.com/rehbeinjarrod/scorpion/issues/349)
