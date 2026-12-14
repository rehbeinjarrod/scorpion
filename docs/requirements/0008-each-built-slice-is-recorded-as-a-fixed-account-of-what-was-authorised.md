---
type: requirement
id: REQ-0008
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
rules:
  - business-rules/0002-settled-records-are-immutable.md
tags: [requirement]
---

# Each built slice is recorded as a fixed account of what was authorised

## Need

The operator needs each slice of work, once built, recorded as a fixed account of what was authorised.

## Rationale

Work is refined while it is built. Without a fixed record of the final authorised text, no one can later tell what a delivery promised.

## Acceptance criteria

- [ ] Each built slice has a committed record of its authorised text.
- [ ] A change to a recorded slice is reported, except a link's target moving.

## Sources

- [Glossary, spec home and ADR lifecycle rules](https://github.com/rehbeinjarrod/scorpion/issues/33)
- [Guard landed specs against change after closure](https://github.com/rehbeinjarrod/scorpion/issues/119)
- [Fail a PR that breaks an ADR's, landed spec's or plugin version's history](https://github.com/rehbeinjarrod/scorpion/issues/218)
