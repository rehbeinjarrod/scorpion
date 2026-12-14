---
type: requirement
id: REQ-0018
level: solution
category: non-functional
quality: maintainability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0003-zod-as-the-schema-source.md
tags: [requirement]
---

# Generated output never drifts from its source

## Need

The operator needs every committed generated file to match a fresh build of its source, and never to be edited by hand.

## Rationale

Generated files look editable. A hand edit is lost at the next build, and a stale file means what ships differs from what was reviewed.

## Acceptance criteria

- [ ] A committed generated file that differs from a fresh build fails the checks.
- [ ] An agent's hand edit to a generated file is refused, with the source to edit named instead.

## Sources

- [What shrinking prose removes](https://github.com/rehbeinjarrod/scorpion/issues/213): the guard on generated files.
- [Pin the toolchain's generated-output check and package scripts with tests](https://github.com/rehbeinjarrod/scorpion/issues/102)
- [Refuse hand edits to generated files](https://github.com/rehbeinjarrod/scorpion/issues/288)
- [ADR 0003](../architecture/decisions/0003-zod-as-the-schema-source.md): the JSON Schemas are generated from Zod.
