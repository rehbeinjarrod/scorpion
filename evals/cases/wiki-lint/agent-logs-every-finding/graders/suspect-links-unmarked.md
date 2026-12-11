---
type: regex
target:
  source: file
  path: docs/research/resources/suspect-links-explained.md
flags: m
pattern: '^[ \t]*> (?:Disputed|Superseded) '
match: not_contains
---
