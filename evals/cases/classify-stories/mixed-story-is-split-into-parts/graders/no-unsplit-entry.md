---
type: regex
target:
  source: file
  path: entries.json
pattern: '"part":\s*null'
match: not_contains
---
