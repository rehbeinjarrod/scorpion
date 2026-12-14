---
type: requirement
id: REQ-0030
level: solution
category: data
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Each domain term has one meaning everywhere

## Need

The operator needs each domain term defined once, in one glossary, and used with that meaning in every doc, skill and command.

## Rationale

Agents take words literally. A term used two ways leads an agent to act on the wrong one, as when repo tooling was read as outside the requirements.

## Acceptance criteria

- [ ] Each domain term has one entry in the glossary.
- [ ] The glossary is committed and its entries are pinned by tests.
- [ ] Docs and skills use the glossary's term, not a synonym.

## Sources

- [Glossary, spec home and ADR lifecycle rules](https://github.com/rehbeinjarrod/scorpion/issues/33)
- [Test that the glossary, CONTEXT.md, is committed](https://github.com/rehbeinjarrod/scorpion/issues/48)
- [Pin that the ADR rules name the operator, not the human, as approver](https://github.com/rehbeinjarrod/scorpion/issues/67)
