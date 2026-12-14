---
type: requirement
id: REQ-0028
level: solution
category: data
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
rules:
  - business-rules/0002-settled-records-are-immutable.md
tags: [requirement]
---

# Every record traces to its origin, and every change is logged

## Need

The operator needs every record to say where it came from, and every change to a record to be logged.

## Rationale

A record with no origin can't be checked or challenged, and a change with no log can't be reviewed or undone.

## Acceptance criteria

- [ ] Each record names its origin: its source, its originator, or the record it derives from.
- [ ] Every link between records resolves to a record of the right kind.
- [ ] Each change to a record is in its history, with when and why.

## Sources

- [Lint: wiki structure checks and safe fixes](https://github.com/rehbeinjarrod/scorpion/issues/5): the wiki's log.
- [Fail a PR that breaks an ADR's, landed spec's or plugin version's history](https://github.com/rehbeinjarrod/scorpion/issues/218)
- [Backfill requirements that the landed specs slice](https://github.com/rehbeinjarrod/scorpion/issues/344)
