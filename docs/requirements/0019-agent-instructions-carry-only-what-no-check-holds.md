---
type: requirement
id: REQ-0019
level: solution
category: non-functional
quality: maintainability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Agent instructions carry only what no check holds

## Need

The operator needs agent instructions, comments included, to carry only what no check holds and an agent must judge.

## Rationale

Every instruction costs context on every run, and one a check already holds can drift from it. Short instructions are read and followed; long ones are skimmed.

## Acceptance criteria

- [ ] No instruction restates a rule an enforcer holds.
- [ ] A comment says only what the code can't, and suppression comments fail the checks.
- [ ] Trimming an instruction doesn't lower the scored behaviour it guides.

## Sources

- [Slice 5: what shrinking prose removes](https://github.com/rehbeinjarrod/scorpion/issues/213)
- [Refuse suppression comments in npm test](https://github.com/rehbeinjarrod/scorpion/issues/272)
- [Sweep the rest of the root AGENTS.md](https://github.com/rehbeinjarrod/scorpion/issues/292)
- [Trim the wiki skills of what they repeat from the rules files](https://github.com/rehbeinjarrod/scorpion/issues/367)
