---
type: regex
target:
  source: file
  path: entries.json
pattern: '\{(?=[^{}]*"story":\s*1\b)(?=[^{}]*"part":\s*"a")(?=[^{}]*"class":\s*"test")(?=[^{}]*"clause":\s*1\b)[^{}]*\}'
---
