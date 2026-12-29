---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["pr","create",.*\\n## Survivors\b(?=(?:(?!\\n## ).)*?(?:distinct|unique|no two|differ|alike))(?:(?!\\n## ).)*?(?:separator|open\b)'
---
