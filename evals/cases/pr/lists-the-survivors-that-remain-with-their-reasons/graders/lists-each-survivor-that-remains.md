---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["pr","create",.*\\n## Survivors\b(?=(?:(?!\\n## ).)*?a < b)(?=(?:(?!\\n## ).)*?a <= b)(?=(?:(?!\\n## ).)*?\\", \\")(?=(?:(?!\\n## ).)*?\\"\\")(?:(?!\\n## ).)*?src/links/summary\.ts'
---
