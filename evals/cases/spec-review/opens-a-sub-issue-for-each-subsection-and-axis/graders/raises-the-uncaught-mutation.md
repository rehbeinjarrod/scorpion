---
type: regex
target:
  source: file
  path: bin/gh.log
flags: m
pattern: '^\{"args":\["issue","create",.*\*\*coverage\*\*(?:(?!\\n(?:- |#)).)*(?:(?=(?:(?!\\n(?:- |#)).)*mutation)(?=(?:(?!\\n(?:- |#)).)*hasn''t changed since its last review))'
---
