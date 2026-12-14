---
type: requirement
id: REQ-0041
level: solution
category: data
priority: wont
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0003-zod-as-the-schema-source.md
tags: [requirement]
---

# JSON Schemas are written by hand

## Need

The JSON Schemas that editors read are written and maintained by hand.

## Rationale

Hand-written schemas would need a second definition for types and validation, or weaker types, and two definitions drift. ADR 0003 generates them from one source, so this end state is ruled out.

## Acceptance criteria

- [ ] Every committed JSON Schema matches a fresh build from its source.

## Sources

- [ADR 0003](../architecture/decisions/0003-zod-as-the-schema-source.md)
- Zod v4 emits JSON Schema 2020-12 from the same definition that gives the types and runtime validation ([Zod JSON Schema](https://zod.dev/json-schema)).
