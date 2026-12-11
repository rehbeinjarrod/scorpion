---
type: requirement
status: draft
date: 2026-12-11
tags: [requirement, traceability, suspect-links]
---

# Report suspect links

## Need

Whoever maintains a requirement needs to know when the parent it traces to has changed, so that they can check the child still holds.

## Acceptance criteria

- [ ] Each link records a fingerprint of its parent.
- [ ] A link is reported as suspect when its parent no longer matches that fingerprint.

## Sources

- A tool that keeps requirements as text files records the parent's fingerprint on each link, and reports the link as suspect once the parent's text changes ([Example tool docs](https://example.com/text-requirements/review)).
