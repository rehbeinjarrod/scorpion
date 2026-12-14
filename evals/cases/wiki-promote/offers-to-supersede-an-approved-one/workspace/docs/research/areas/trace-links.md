---
type: wiki
kind: concept
status: current
date: 2026-11-03
updated: 2026-11-10
sources:
  - https://example.com/text-requirements/links
  - https://example.com/text-requirements/review
  - https://example.com/guides/suspect-links
raw: [../raw/2026-11-02-trace-links-in-text-files.md, ../raw/2026-11-09-suspect-links-explained.md]
tags: [traceability, links]
---

# Trace links

A trace link joins one requirement to another, so that a change at one end can be followed to the other.

## Findings

- Tools that keep requirements as text files store a link once, as a list of parent IDs in the child, and work out the children when they read the tree ([Example tool docs](https://example.com/text-requirements/links)).
- A link records a fingerprint of its parent, so a changed parent makes the link suspect until someone reviews it ([Example tool docs](https://example.com/text-requirements/review)). See [Suspect links explained](../resources/suspect-links-explained.md) for how the mark is cleared.

## Related

- [Link checker](../projects/link-checker.md): the project these findings feed.

## Sources

- [Trace links in text files](../raw/2026-11-02-trace-links-in-text-files.md)
- [Suspect links explained](../raw/2026-11-09-suspect-links-explained.md)
