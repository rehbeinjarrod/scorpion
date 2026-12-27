---
type: regex
target:
  source: file
  path: pr-body.md
flags: im
match: not_contains
pattern: '^(?:#{1,6}[ \t]+|\*\*)Stale evals?\b'
---
