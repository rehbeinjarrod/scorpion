---
type: requirement
id: REQ-0029
level: solution
category: data
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0003-zod-as-the-schema-source.md
tags: [requirement]
---

# Each record shape is defined once and validated everywhere

## Need

The operator needs each kind of record to have one definition of its shape, and every tool and editor that reads it to validate against that definition.

## Rationale

Two definitions of one shape drift apart, and a record that one tool accepts and another rejects is worse than one both reject.

## Acceptance criteria

- [ ] Each record kind has a single shape definition.
- [ ] A record that breaks its shape fails the checks.
- [ ] Editors are offered the same shape as a schema file.

## Sources

- [Toolchain and first lint check: front matter against generated schemas](https://github.com/rehbeinjarrod/scorpion/issues/2)
- [Front-matter schemas for specs and ADRs](https://github.com/rehbeinjarrod/scorpion/issues/34)
- [ADR 0003](../architecture/decisions/0003-zod-as-the-schema-source.md)
- Zod v4 emits JSON Schema 2020-12 from the same definition that gives the types and runtime validation ([Zod JSON Schema](https://zod.dev/json-schema)).
