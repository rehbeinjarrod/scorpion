---
type: requirement
id: REQ-0046
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-15
tags: [requirement]
---

# Policies are recorded as business rules that requirements point up to

## Need

The operator needs each policy the business holds recorded once, as a business rule citing where it was stated or decided, so that requirements can point up to it.

## Rationale

A policy restated wherever it applies drifts between its copies, and a requirement that follows from it has nothing to cite. Recording the policy apart from the requirements lets a constraint show its source, and lets the policy change in one place.

## Acceptance criteria

- [ ] Each business rule has a permanent identity, a statement, a rationale, who holds it and a link to where it was stated or decided.
- [ ] A requirement can point up to the business rules it follows from.
- [ ] A constraint names its source: a business rule or a decision.
- [ ] A business rule names no requirement.

## Sources

- [Backfill requirements that the landed specs slice](https://github.com/rehbeinjarrod/scorpion/issues/344)
- BABOK defines a business rule as "A specific, practicable, testable directive that is under the control of the business", apart from a requirement ([BABOK glossary](https://www.iiba.org/career-resources/a-business-analysis-professionals-foundation-for-success/babok/glossary/)).
- ISO/IEC/IEEE 29148 gives business and operational policies and rules their own sections, apart from requirements and constraints (clauses 9.3.11 and 9.4.11, [ISO/IEC/IEEE 29148:2018 preview](https://cdn.standards.iteh.ai/samples/72089/62bb2ea1ef8b4f33a80d984f826267c1/ISO-IEC-IEEE-29148-2018.pdf)).
