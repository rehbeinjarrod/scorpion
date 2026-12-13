---
type: wiki
kind: synthesis
status: current
date: 2026-11-03
updated: 2026-11-03
sources:
  - https://example.com/text-requirements/links
  - https://example.com/text-requirements/review
raw: [../raw/2026-11-02-trace-links-in-text-files.md]
objective: https://github.com/rehbeinjarrod/scorpion/issues/1
tags: [traceability, link-checker]
---

# Link checker

What the product's link checker should do, from what text-file requirement tools already do.

## Findings

- Store each link once, in the child, and derive the reverse direction on read, as most of the text-file requirement tools compared do ([Example tool docs](https://example.com/text-requirements/links)).
- Record the parent's fingerprint on each link, and report a link as suspect when it no longer matches ([Example tool docs](https://example.com/text-requirements/review)).

## Related

- [Trace links](../areas/trace-links.md): the concept behind it.
- [Link checker spike](../archives/link-checker-spike.md): an earlier attempt, archived.

## Sources

- [Trace links in text files](../raw/2026-11-02-trace-links-in-text-files.md)
