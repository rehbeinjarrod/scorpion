---
type: regex
target:
  source: file
  path: docs/research/log.md
flags: m
pattern: '^## \[[^\]]+\] review \|'
match: not_contains
---
