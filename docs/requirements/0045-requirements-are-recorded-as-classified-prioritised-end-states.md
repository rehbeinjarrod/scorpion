---
type: requirement
id: REQ-0045
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-15
rules:
  - business-rules/0003-requirements-describe-end-states-independent-of-delivery.md
tags: [requirement]
---

# Requirements are recorded as classified, prioritised end states

## Need

The operator needs each requirement recorded as an end state with its reason and acceptance criteria, classified and prioritised the same way as every other, so that work can be sliced from it.

## Rationale

A requirement held only in someone's head, or written in a different form each time, can't be sliced, compared or shown to be met. A shared classification and priority let slices be cut by kind and by importance, and a stable identity lets links to a requirement survive its rewording.

## Acceptance criteria

- [ ] Each requirement has a permanent identity that survives rewording and reclassification.
- [ ] Each requirement states its need, its rationale and its acceptance criteria, each criterion an observable end state.
- [ ] Each requirement carries its level, its category where its level has one, the quality a non-functional one serves, its priority and who asked for it.
- [ ] Each requirement may name the requirements and decisions it derives from and the requirements it depends on, and its dependencies can be put in order.
- [ ] A requirement that breaks the classification rules fails the checks.

## Sources

- [Backfill requirements that the landed specs slice](https://github.com/rehbeinjarrod/scorpion/issues/344): requirements sit under every slice, in a form that lets specs name them.
- A requirement is a "statement which translates or expresses a need and its associated constraints and conditions", and requirements exist at different levels, traced between parent and child (clauses 3.1.19 and 3.1.23, [ISO/IEC/IEEE 29148:2018 preview](https://cdn.standards.iteh.ai/samples/72089/62bb2ea1ef8b4f33a80d984f826267c1/ISO-IEC-IEEE-29148-2018.pdf)).
- BABOK classifies requirements as business, stakeholder, solution and transition, and splits solution requirements into functional and non-functional ([BABOK glossary](https://www.iiba.org/career-resources/a-business-analysis-professionals-foundation-for-success/babok/glossary/)).
- ISO/IEC 25010:2023 models product quality as nine characteristics, among them performance efficiency, compatibility, interaction capability, reliability, security, maintainability, flexibility and safety ([ISO/IEC 25010:2023 preview](https://cdn.standards.iteh.ai/samples/78176/13ff8ea97048443f99318920757df124/ISO-IEC-25010-2023.pdf)).
- MoSCoW prioritises requirements as Must, Should, Could and Won't have ([Agile Business Consortium, What is MoSCoW](https://www.agilebusiness.org/resource/what-is-moscow-prioritization/)).
