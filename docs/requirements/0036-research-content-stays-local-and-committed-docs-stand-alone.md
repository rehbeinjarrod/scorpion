---
type: requirement
id: REQ-0036
level: solution
category: constraint
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0002-local-only-research-wiki.md
tags: [requirement]
---

# Research content stays local, and committed docs stand alone

## Need

The operator needs research content kept on the operator's machine, out of git, and every committed doc to stand without it.

## Rationale

Research is written as private notes, and once committed it stays in git's history for good. Docs that leaned on it would be unreadable in every other clone.

## Acceptance criteria

- [ ] No research content is tracked by git, apart from the wiki's rules and dashboard.
- [ ] No committed doc links into the research.
- [ ] A committed doc that uses a finding restates it and cites its primary source.

## Sources

- [ADR 0002](../architecture/decisions/0002-local-only-research-wiki.md)
- [Commit the research wiki's machinery: rules, templates, ignore change](https://github.com/rehbeinjarrod/scorpion/issues/3)
- [Pin `docs check` leaving out links in tracked research-wiki content](https://github.com/rehbeinjarrod/scorpion/issues/187)
