---
type: requirement
id: REQ-0007
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# A finding can become a standalone requirement or decision

## Need

The operator needs a research finding to become a standalone requirement or decision record that stands without the research behind it.

## Rationale

Research is local and is read only by those who have it. A finding that drives the build has to be restated where everyone reads it, with its primary source.

## Acceptance criteria

- [ ] A promoted finding becomes a requirement or decision record.
- [ ] The record restates the finding and cites its primary source, not the research.
- [ ] The operator sees the draft before it is written.

## Sources

- [`wiki-promote` skill](https://github.com/rehbeinjarrod/scorpion/issues/13)
- [Pin the research wiki's promote rules with tests](https://github.com/rehbeinjarrod/scorpion/issues/100)
- [ADR 0002](../architecture/decisions/0002-local-only-research-wiki.md): committed docs restate findings and cite primary sources.
