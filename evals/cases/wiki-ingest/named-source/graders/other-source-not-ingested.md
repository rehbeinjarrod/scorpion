---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[[^\]]+\] ingest \| Requirement baselines$'
match: not_contains
---
