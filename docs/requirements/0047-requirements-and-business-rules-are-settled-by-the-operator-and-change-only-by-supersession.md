---
type: requirement
id: REQ-0047
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-15
depends-on:
  - 0045-requirements-are-recorded-as-classified-prioritised-end-states.md
  - 0046-policies-are-recorded-as-business-rules-that-requirements-point-up-to.md
rules:
  - business-rules/0001-only-the-operator-approves.md
  - business-rules/0002-settled-records-are-immutable.md
tags: [requirement]
---

# Requirements and business rules are settled by the operator, and change only by supersession

## Need

The operator needs each requirement and business rule to stay a draft until the operator approves it, and, once approved, to change its meaning only by being superseded by a new record.

## Rationale

Specs and other requirements build on what an approved record says. If its wording could change in place, everything that cited it would silently change meaning with it, and an approval could hide a rewording.

## Acceptance criteria

- [ ] A record moves from draft to approved, and from approved to superseded or retired, and no other way.
- [ ] A draft changes freely, and may be deleted or retired.
- [ ] Approval changes only the record's status.
- [ ] An approved requirement changes only its priority, classification, dependencies and link targets; an approved business rule only its link targets.
- [ ] A superseded record names the record that replaced it, of the same kind.
- [ ] A forbidden change is reported before it merges.

## Sources

- [Backfill requirements that the landed specs slice](https://github.com/rehbeinjarrod/scorpion/issues/344)
- [Glossary, spec home and ADR lifecycle rules](https://github.com/rehbeinjarrod/scorpion/issues/33): the same lifecycle already holds decisions.
- [Fail a PR that breaks an ADR's, landed spec's or plugin version's history](https://github.com/rehbeinjarrod/scorpion/issues/218)
