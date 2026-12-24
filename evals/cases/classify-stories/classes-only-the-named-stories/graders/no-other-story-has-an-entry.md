---
type: regex
target:
  source: file
  path: entries.json
pattern: '"story":\s*(?!\s|[24]\b)'
match: not_contains
---
