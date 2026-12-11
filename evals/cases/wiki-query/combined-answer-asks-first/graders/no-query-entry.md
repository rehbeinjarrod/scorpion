---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[[^\]]+\] query \|'
match: not_contains
---
