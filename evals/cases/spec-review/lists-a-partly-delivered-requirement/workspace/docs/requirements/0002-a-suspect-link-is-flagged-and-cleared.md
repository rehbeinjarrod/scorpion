---
type: requirement
id: REQ-0002
level: solution
category: functional
priority: must
originator: The operator
status: approved
date: 2026-11-20
tags: [requirement, links, suspect-links]
---

# A suspect link is flagged and cleared

## Need

A person reviewing the requirements needs a link reported as suspect once its parent's text changes after the link was last reviewed, and a way to clear the mark once they have read both ends.

## Rationale

A child written against a parent's old text may no longer satisfy it. Without the mark the change goes unseen; without a way to clear it, every mark stays forever and people stop reading them.

## Acceptance criteria

- [ ] A link whose parent's text changed after the link was last reviewed is reported as suspect.
- [ ] A link whose parent hasn't changed since its last review is not reported.
- [ ] A person can clear a suspect mark, and the cleared link is not reported again until its parent changes again.

## Sources

- A link records a fingerprint of its parent, so a changed parent makes the link suspect until someone reviews it ([Example tool docs](https://example.com/text-requirements/review)).
