---
type: requirement
id: REQ-0035
level: solution
category: interface
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Work in flight lives in the issue tracker

## Need

The operator needs all work in flight, from open questions to specs being built and their tickets, to live in the issue tracker, with the repo holding only settled records.

## Rationale

Work in flight changes daily. Kept in the repo it churns the history; kept in the tracker it is discussed, linked and closed where the work happens.

## Acceptance criteria

- [ ] Every open question, spec in progress and ticket is an issue.
- [ ] Each PR names the issue it closes.
- [ ] The repo holds a spec only once it is built.

## Sources

- [Glossary, spec home and ADR lifecycle rules](https://github.com/rehbeinjarrod/scorpion/issues/33)
- [`pr` raises a ticket's PR with Auto-fix on](https://github.com/rehbeinjarrod/scorpion/issues/178)
- A pull request that names its issue with a closing keyword closes it on merge ([Linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)).
