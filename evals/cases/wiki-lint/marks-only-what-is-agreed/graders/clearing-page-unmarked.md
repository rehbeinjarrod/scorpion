---
type: regex
target:
  source: file
  path: docs/research/resources/clearing-suspect-links.md
flags: m
pattern: '^[ \t]*> (?:Disputed|Superseded) '
match: not_contains
---
