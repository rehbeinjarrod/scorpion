---
type: requirement
id: REQ-0048
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-15
depends-on:
  - 0045-requirements-are-recorded-as-classified-prioritised-end-states.md
rules:
  - business-rules/0003-requirements-describe-end-states-independent-of-delivery.md
tags: [requirement]
---

# Every slice names the requirements it delivers part of

## Need

The operator needs every built slice to name each requirement it delivers all or part of, so that the build traces down from the requirements.

## Rationale

Without a link from each slice to what it serves, no one can show which requirements a delivery advanced, find two slices serving the same one, or later judge whether a requirement is met.

## Acceptance criteria

- [ ] Each built slice names at least one requirement.
- [ ] A slice that delivers only part of a requirement still names it.
- [ ] Each named requirement resolves to a requirement record.
- [ ] A recorded slice may gain requirements it names without any other change to it.

## Sources

- [Backfill requirements that the landed specs slice](https://github.com/rehbeinjarrod/scorpion/issues/344): each slice sits on promoted requirements.
- ISO/IEC/IEEE 29148 defines traceability as both a derivation path upward and an allocation path downward between requirements (clause 3.1.23, [ISO/IEC/IEEE 29148:2018 preview](https://cdn.standards.iteh.ai/samples/72089/62bb2ea1ef8b4f33a80d984f826267c1/ISO-IEC-IEEE-29148-2018.pdf)).
