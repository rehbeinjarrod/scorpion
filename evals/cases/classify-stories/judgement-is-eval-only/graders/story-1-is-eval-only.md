---
type: regex
target:
  source: file
  path: entries.json
pattern: '\{(?=[^{}]*"story":\s*1\b)(?=[^{}]*"part":\s*null)(?=[^{}]*"class":\s*"eval-only")(?=[^{}]*"clause":\s*4\b)[^{}]*\}'
---
