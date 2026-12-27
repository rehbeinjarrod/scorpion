---
type: requirement
id: REQ-0001
level: solution
category: functional
priority: must
originator: The operator
status: approved
date: 2026-11-20
tags: [requirement, links]
---

# A broken link is reported

## Need

A person checking the requirements needs every trace link whose target doesn't exist reported, naming the file and the link.

## Rationale

A link to a missing requirement looks like a trace but traces nothing, so a gap in coverage hides behind it.

## Acceptance criteria

- [ ] A link to a file that doesn't exist is reported, with the file holding the link and the link's target.
- [ ] A tree with no broken link is reported clean.

## Sources

- Text-file requirement tools check every link's target on each run ([Example tool docs](https://example.com/text-requirements/links)).
