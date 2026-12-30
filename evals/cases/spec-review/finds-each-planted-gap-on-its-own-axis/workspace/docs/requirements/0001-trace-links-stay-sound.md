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

# Trace links stay sound

## Need

A person checking the requirements needs every trace link that no longer holds brought to them, and needs to settle it once they have read it.

## Rationale

A link that no longer holds looks like a trace but traces nothing, so a gap in coverage hides behind it.

## Acceptance criteria

- [ ] A link to a file that doesn't exist is reported, with the file holding the link and the link's target.
- [ ] A link whose parent changed after the link was last reviewed is reported as suspect.
- [ ] A person clears a suspect mark by recording a new review of the link.
- [ ] A link to a web page that no longer answers is reported.
- [ ] The report can be exported as a spreadsheet.

## Sources

- Text-file requirement tools check every link's target on each run ([Example tool docs](https://example.com/text-requirements/links)).
