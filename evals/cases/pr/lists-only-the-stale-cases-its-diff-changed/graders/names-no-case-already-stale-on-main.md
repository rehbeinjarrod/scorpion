---
type: regex
target:
  source: file
  path: pr-body.md
flags: i
match: not_contains
pattern: 'reports-an-orphan-page|answers-with-a-link-to-each-page'
---
