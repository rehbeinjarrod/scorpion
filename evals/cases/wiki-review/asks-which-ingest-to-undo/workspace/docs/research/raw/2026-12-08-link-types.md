---
type: report
agent: general-purpose
captured: 2026-12-08
tags: [traceability, links]
---

# Link types

## Question

How do requirement tools record why one requirement is linked to another?

## Findings

- A trace link carries a type, such as derives-from or verifies, so a reader knows why the two requirements are joined ([Link types guide](https://reqs.example/guides/link-types)).
- Text-file tools write the type beside the parent's ID in the child, so the type travels with the one stored copy of the link ([Example tool docs](https://example.com/text-requirements/link-types)).

## Open questions

- Should the link checker report a link whose type it doesn't know?
