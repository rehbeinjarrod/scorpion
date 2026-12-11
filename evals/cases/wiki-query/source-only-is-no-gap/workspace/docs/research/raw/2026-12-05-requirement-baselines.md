---
type: report
agent: general-purpose
captured: 2026-12-05
tags: [baselines]
---

# Requirement baselines

## Question

How do text-file requirements tools record a baseline, a fixed set of requirements a release is built against?

## Findings

- A baseline is a named tag on the repository, so it costs nothing to make and can't drift ([Example tool docs](https://example.com/text-requirements/baselines)).
- Two baselines are compared file by file, and a requirement whose text changed between them is listed as changed, with its trace links ([Example tool docs](https://example.com/text-requirements/compare)).

## Open questions

- Should a suspect link raised after a baseline block the next one?
