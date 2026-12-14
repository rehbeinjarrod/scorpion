---
type: requirement
id: REQ-0031
level: solution
category: interface
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Commands are machine-readable

## Need

Agents and CI need every command's results in a form a program can read, with an exit code that says how it went.

## Rationale

Agents and CI act on command output. Prose output has to be parsed by guesswork, and a command that exits 0 on failure lets failures through.

## Acceptance criteria

- [ ] A command's findings are printed as structured data.
- [ ] A command exits 0 on success, 1 on findings and 2 on a usage or environment error.
- [ ] A command's usage is printed on request, and on a bad call.

## Sources

- [Fail a PR that breaks an ADR's, landed spec's or plugin version's history](https://github.com/rehbeinjarrod/scorpion/issues/218): findings as JSON, exit 1 when there are any.
- [Print a command's usage with --help](https://github.com/rehbeinjarrod/scorpion/issues/289)
