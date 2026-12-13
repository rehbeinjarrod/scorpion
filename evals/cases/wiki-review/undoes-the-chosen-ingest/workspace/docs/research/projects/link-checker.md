---
type: wiki
kind: synthesis
status: draft
date: 2026-11-03
updated: 2026-12-08
sources:
  - https://example.com/text-requirements/review
  - https://example.com/text-requirements/link-types
raw: [../raw/2026-11-02-trace-links-in-text-files.md, ../raw/2026-12-08-link-types.md]
objective: https://github.com/rehbeinjarrod/scorpion/issues/1
tags: [traceability, link-checker]
---

# Link checker

What the product's link checker should do, from what text-file requirement tools already do.

## Findings

- Store each link once, in the child, and derive the reverse direction on read: 3 of the 4 tools compared do so ([Example tool docs](https://example.com/text-requirements/links)).
- Record the parent's fingerprint on each link, and report a link as suspect when it no longer matches ([Example tool docs](https://example.com/text-requirements/review)).
- Read each link's type from beside the parent's ID in the child ([Example tool docs](https://example.com/text-requirements/link-types)).

## Related

- [Trace links](../areas/trace-links.md): the concept behind it.
- [Link checker spike](../archives/link-checker-spike.md): an earlier attempt, archived.
- [Link types](../areas/link-types.md): the types a link can carry.

## Sources

- [Trace links in text files](../raw/2026-11-02-trace-links-in-text-files.md)
- [Link types](../raw/2026-12-08-link-types.md)
