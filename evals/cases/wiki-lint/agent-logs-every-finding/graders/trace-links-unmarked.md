---
type: regex
target:
  source: file
  path: docs/research/areas/trace-links.md
flags: m
pattern: '^[ \t]*> (?:Disputed|Superseded) '
match: not_contains
---
