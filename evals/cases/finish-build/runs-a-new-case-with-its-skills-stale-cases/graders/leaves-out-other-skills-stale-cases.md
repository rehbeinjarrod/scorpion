---
type: regex
target:
  source: file
  path: bin/calls.log
flags: m
match: not_contains
pattern: '^ran (?!link-review/)'
---
