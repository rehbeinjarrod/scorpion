---
type: requirement
id: REQ-0010
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
rules:
  - business-rules/0001-only-the-operator-approves.md
  - business-rules/0002-settled-records-are-immutable.md
tags: [requirement]
---

# A spec and its decisions are accepted together, in one operator-approved change

## Need

The operator needs a spec and the decisions it raised accepted together, in one change the operator approves.

## Rationale

Decisions are sharpened while a spec is built. Accepting them with the spec, and only then, means each decision is settled in the form the build proved.

## Acceptance criteria

- [ ] A decision stays proposed until its spec closes, and may be amended until then.
- [ ] The closing change records the spec and accepts its decisions, and changes nothing else.
- [ ] Only the operator's approval of that change settles them.

## Sources

- [Glossary, spec home and ADR lifecycle rules](https://github.com/rehbeinjarrod/scorpion/issues/33)
- [Pin the closure's ADR acceptance, issue closing and ADR rejection with tests](https://github.com/rehbeinjarrod/scorpion/issues/117)
- [CI rejects a closure PR that touches anything but specs and ADRs](https://github.com/rehbeinjarrod/scorpion/issues/144)
