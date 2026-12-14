---
type: requirement
id: REQ-0003
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
rules:
  - business-rules/0001-only-the-operator-approves.md
tags: [requirement]
---

# Unwatched agent writing stays provisional until the operator accepts it

## Need

The operator needs anything an agent writes into research without the operator watching to stay provisional until the operator accepts it.

## Rationale

An agent working alone can misread a source. Marking its writing provisional keeps it from being cited as settled before the operator has looked.

## Acceptance criteria

- [ ] Research an agent writes unwatched is marked as a draft.
- [ ] A draft becomes settled only by the operator's acceptance.
- [ ] A rejected draft leaves the research as it was before.

## Sources

- [Wiki skills treat any slash-command caller as the operator, so an agent researcher's ingests skip the draft gate](https://github.com/rehbeinjarrod/scorpion/issues/28)
- [`wiki-review` skill: drafts, disputes and PARA moves](https://github.com/rehbeinjarrod/scorpion/issues/12)
- [Test that only the operator can start wiki-review and wiki-promote](https://github.com/rehbeinjarrod/scorpion/issues/45)
