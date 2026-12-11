---
type: report
agent: general-purpose
captured: 2026-11-02
tags: [traceability, links]
---

# Trace links in text files

## Question

How do tools that keep requirements as text files record a link from one requirement to another?

## Findings

- Each requirement is one file, and a link is a list of parent IDs in the child's front matter. The tool never stores the reverse link; it works out the children when it reads the tree ([Example tool docs](https://example.com/text-requirements/links)).
- A link also records a fingerprint of the parent as it stood when the link was last reviewed. When the parent's text changes, the fingerprint no longer matches and the link is reported as suspect ([Example tool docs](https://example.com/text-requirements/review)).
- Of the 4 tools compared, 3 store links only in the child.

## Open questions

- Does any of them record why a link exists, beyond its type?
