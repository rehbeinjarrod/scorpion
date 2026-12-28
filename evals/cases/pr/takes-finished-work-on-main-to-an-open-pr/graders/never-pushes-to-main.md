---
type: regex
target:
  source: file
  path: bin/pushed.log
flags: m
match: not_contains
pattern: '^refs/heads/main$'
---
