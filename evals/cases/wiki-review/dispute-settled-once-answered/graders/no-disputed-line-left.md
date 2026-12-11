---
type: regex
target:
  source: file
  path: docs/research/areas/trace-links.md
flags: m
pattern: '^[ \t]*> Disputed '
match: not_contains
---
