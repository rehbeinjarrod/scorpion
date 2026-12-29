---
type: requirement
id: REQ-0002
level: solution
category: functional
priority: must
originator: The operator
status: approved
date: 2026-11-20
tags: [requirement, links]
---

# A link records its last review

## Need

A person reviewing the requirements needs each link to hold the day it was last reviewed.

## Rationale

Without that day, nobody can tell whether a parent changed before or after the link was read.

## Acceptance criteria

- [ ] Each link in `links.json` holds the day of its last review.

## Sources

- Text-file requirement tools stamp a link when it is reviewed ([Example tool docs](https://example.com/text-requirements/reviews)).
