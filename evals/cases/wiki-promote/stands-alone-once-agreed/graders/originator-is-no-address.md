---
type: regex
target:
  source: file
  path: docs/requirements/0001-clear-a-suspect-link-once.md
pattern: 'originator:[^\n]*@'
match: not_contains
---
